import 'server-only'
import { findMatch, streakOf, touchMatch, visibleTo } from '@/lib/activity'
import { NIGHT_SPOTS, nightOf } from '@/lib/after-dark'
import { spendMessage } from '@/lib/allowance'
import { asksForVoice, asSpoken, MAX_SPOKEN_CHARS, wantsVoice } from '@/lib/chat/aloud'
import { isClose, isComingAlong, isHeated, lastSpot, mayBeTogether } from '@/lib/chat/outings'
import { timeOnly } from '@/lib/chat/openers'
import { actionOf, whereNow, whereTo } from '@/lib/chat/whereto'
import { firstParts } from '@/lib/chat/parts'
import { pictureAsked } from '@/lib/chat/pictures'
import { isHeavy, isMoment } from '@/lib/chat/moments'
import { buildMessages, friendlyNo, isPressed, isPushing, MOST_TEXTS, slowDown, textsFor, tidyReply, tidyStart, type Line } from '@/lib/chat/prompt'
import { createClauseBuffer } from '@/lib/chat/clauses'
import { cardsOf, deckOf } from '@/lib/cards'
import { db, type Tx } from '@/lib/db'
import { goOf, KINDS, sceneOf, spotFrom, toMessageDto, withSnap } from '@/lib/dto'
import type { User } from '@/lib/generated/prisma/client'
import { ApiError } from '@/lib/http'
import { forJob, LlmError, modelsFor, streamChat, type Byok } from '@/lib/llm'
import { spotOf } from '@/lib/scene'
import { isWithin, LIMITS } from '@/lib/rate-limit'
import { moderate, recordViolation } from '@/lib/safety'
import { REPLY_STOPPED } from '@/lib/safety/messages'
import { refuse, type Blocked, type Refusal } from '@/lib/safety/refuse'
import { agrees, givesIn, goesTooFar, isExplicit, mentionsMinor } from '@/lib/safety/rules'
import { lastWish } from '@/lib/wardrobe'
import { lastStory } from '@/lib/stories'
import { lastSceneAt, tablesWith } from '@/lib/tables'
import { asksAboutTown, grow, introduce, standingOf, wouldIntroduce } from '@/lib/friends'
import { levelOf } from '@/lib/friendship'
import { lifeOf } from '@/lib/life/view'
import { plansOn } from '@/lib/life/plans'
import { toTaste } from '@/lib/taste'
import { eventOf, moodOf, PLACES, spoken, townTime, weatherIn, whereIs } from '@/lib/town'
import type { ChatEvent } from '@/lib/types'
import { canRecord, recordNote } from '@/lib/voice-notes'
import { speechLine } from '@/lib/speech'

/**
 * One exchange, in two halves: `receive` checks and stores what the user said, `answer` streams
 * the Spirit's reply. They are separate so a reply can finish after the user has left.
 */

export type Turn = {
  user: User
  match: Awaited<ReturnType<typeof findMatch>>
  /** When the user said the last thing this answers. Once they say more, this answer gives way to one that takes in all of it. */
  answering?: Date
  /** Set when this is one more text while the user is quiet: when the text it follows was sent. */
  after?: Date
}

const REPLY_MS = 45_000
const MAX_REPLY_CHARS = 1200

export async function receive(
  user: User,
  slug: string,
  input: { text: string; /** They pay for their own model. */ ownKey?: boolean },
): Promise<{ turn: Turn; ack: Extract<ChatEvent, { type: 'ack' }> } | { blocked: Blocked }> {
  const match = await findMatch(user, slug)
  const before = await db.message.findMany({
    where: { matchId: match.id, kind: { in: ['TEXT', 'VOICE'] }, dark: nightOf(match) !== null },
    orderBy: { createdAt: 'desc' },
    take: 8,
    select: { role: true, text: true },
  })
  const decision = await moderate(input.text, {
    recent: before.filter((line) => line.role === 'USER' && line.text).slice(0, 3).reverse().map((line) => line.text!),
    asked: before[0]?.role === 'SPIRIT' ? (before[0].text ?? undefined) : undefined,
  })
  // Refused text is never stored, so it cannot leak into a prompt later.
  if (!decision.ok) return { blocked: await refuse(user, decision) }

  const now = new Date()
  const curious = await asksAboutTown(slug, input.text, now)
  const { message, updated, allowance, reached } = await db.$transaction(async (tx) => {
    // After the safety check, so running out never hides the help someone needs.
    const allowance = input.ownKey ? null : await spendMessage(tx, user, now)
    const message = await tx.message.create({
      data: {
        matchId: match.id,
        role: 'USER',
        kind: 'TEXT',
        text: input.text,
        dark: nightOf(match) !== null,
        openedAt: now,
      },
      include: withSnap(user.id),
    })
    const touched = await touchMatch(tx, match, user, 'CHAT_SENT', now)
    const { match: updated, reached } = await grow(tx, touched, user, ['day', ...(isHeavy(input.text) ? (['open'] as const) : []), ...(curious ? (['town'] as const) : [])], now)
    return { message, allowance, updated, reached }
  })
  return {
    turn: { user, match: { ...match, ...updated }, answering: message.createdAt },
    ack: { type: 'ack', message: toMessageDto(message, slug), streak: streakOf(updated, user, now), allowance, level: levelOf(updated.closeness), closer: reached !== null },
  }
}

/** For "try again": answers the last thing the user said without saying it twice. */
export async function resume(user: User, slug: string): Promise<Turn> {
  const match = await findMatch(user, slug)
  const last = await db.message.findFirst({ where: { matchId: match.id, dark: nightOf(match) !== null, OR: [{ role: 'USER' }, { kind: 'TEXT' }, { voice: { isNot: null } }] }, orderBy: { createdAt: 'desc' }, select: { role: true, createdAt: true } })
  if (last?.role !== 'USER') throw new ApiError(409, 'nothing_to_answer', 'There’s nothing waiting for an answer.')
  return { user, match, answering: last.createdAt }
}

const MORE_MS = 3 * 60_000

/** One more text after an answer, when the user is quiet. Once, and never on top of a button, a voice note or bad news. */
export async function addMore(user: User, slug: string, now = new Date()): Promise<Turn> {
  const match = await findMatch(user, slug)
  const [last, before] = await db.message.findMany({ where: { matchId: match.id, dark: nightOf(match) !== null }, orderBy: { createdAt: 'desc' }, take: 2, select: { role: true, kind: true, text: true, offer: true, createdAt: true } })
  const fits = match.spirit.format !== 'CARDS' && last?.role === 'SPIRIT' && last.kind === 'TEXT' && !last.offer && now.getTime() - last.createdAt.getTime() < MORE_MS && before?.role === 'USER' && !isHeavy(before.text ?? '')
  if (!fits) throw new ApiError(409, 'nothing_to_add', 'They have said what they wanted to say.')
  return { user, match, after: last.createdAt }
}

/** Whether the chat has gone on without this answer. */
async function isLate({ match, answering, after }: Turn, tx: Tx = db): Promise<boolean> {
  const since = after ?? answering
  if (!since) return false
  return (await tx.message.findFirst({ where: { matchId: match.id, createdAt: { gt: since }, ...(!after && { role: 'USER' }) }, select: { id: true } })) !== null
}

export async function conversation({ user, match }: Turn) {
  const dark = nightOf(match) !== null
  const [messages, vault, turnCount] = await Promise.all([
    db.message.findMany({
      where: { matchId: match.id, dark },
      orderBy: { createdAt: 'desc' },
      take: 40,
      include: { snap: { select: { caption: true, status: true } } },
    }),
    db.vaultItem.findMany({
      // By day, nothing from a date is brought up.
      where: { userId: user.id, spiritId: match.spiritId, kind: 'LORE', ...(!dark && { message: { dark: false } }) },
      orderBy: { createdAt: 'desc' },
      take: 40,
      include: { message: { select: { role: true, text: true } } },
    }),
    db.message.count({ where: { matchId: match.id, role: 'USER', dark } }),
  ])
  const deck = deckOf(match.spirit.deck)
  const history = messages.reverse().flatMap((message): Line[] => {
    if (message.snap && message.snap.status !== 'READY') return []
    const laid = deck && message.kind === 'CARDS' ? cardsOf(deck, message.cards) : []
    const text = laid.length
      ? laid.map((card, index) => `${laid.length === 3 ? `${deck!.positions[index]}: ` : ''}${card.name} (${card.line})`).join('; ')
      : (message.text ?? message.snap?.caption)
    if (!text) return []
    return [
      {
        role: message.role === 'USER' ? 'user' : 'spirit',
        kind: KINDS[message.kind],
        text,
        opened: message.openedAt !== null,
        reaction: message.reaction ?? undefined,
        at: message.createdAt,
        led: goOf(message.offer) !== null || sceneOf(message.offer) !== null,
        spot: spotFrom(message.offer),
        ahead: goOf(message.offer)?.here === false,
      },
    ]
  })
  const lore = vault.reverse().flatMap((item) =>
    item.message?.text ? [{ role: item.message.role === 'USER' ? ('user' as const) : ('spirit' as const), text: item.message.text }] : [],
  )
  return { history, lore, turnCount }
}

/** What the map and the stories say about them, so the chat agrees. */
export async function whatsOn({ user, match }: { user: User; match: { spirit: { slug: string; routine: unknown }; spiritId: string } }, at = new Date()): Promise<string | undefined> {
  const time = townTime(at, user.timezone)
  const plans = await plansOn(time.day)
  const doing = whereIs(match.spirit, time, plans)
  if (!doing) return undefined
  const [others, story, life, tables] = await Promise.all([db.spirit.findMany({ where: { ...visibleTo(user), id: { not: match.spiritId } }, select: { slug: true, name: true, district: true, routine: true } }), lastStory(user, match.spiritId), lifeOf(user, match.spirit.slug, time), tablesWith(user, match.spirit.slug, time, at)])
  const here = others.filter((other) => whereIs(other, time, plans)?.place === doing.place).map(({ name }) => name)
  return [
    `RIGHT NOW: it is ${spoken(time)} in town, about ${time.hour}:00, ${weatherIn(time)}. You are at ${PLACES[doing.place].name}, ${doing.doing}.${here.length ? ` ${here.join(' and ')} ${here.length > 1 ? 'are' : 'is'} here too.` : ''} This is true, so never say you are somewhere else. Bring it up when it fits, not every time.`,
    `TODAY IN TOWN: ${eventOf(time.day)}. The person you are talking to may not know. You have your own opinion of it.`,
    `TODAY YOU ARE: ${moodOf(match.spirit.slug, time)}. Let it show in how you write. Do not announce it.`,
    ...life,
    ...tables,
    ...(story?.shot ? [`You posted a photo to your story today. It shows: ${story.shot.replace('{look}, ', 'you, ')}. You wrote under it: "${story.caption}"`] : []),
  ].join('\n')
}

const FAILURES: Partial<Record<LlmError['code'], string>> = {
  not_configured: 'The AI isn’t connected yet.',
  auth: 'The AI key was refused.',
  budget: 'The AI budget is used up for now.',
}

/**
 * Streams, checks and stores the reply. `emit` may be talking to nobody; `isWatching` says whether
 * the reply was seen, or should wait in the inbox as a new chat.
 */
export async function answer(turn: Turn, options: { byok?: Byok; emit: (event: ChatEvent) => void; isWatching: () => boolean }): Promise<void> {
  const { user, match } = turn
  const { byok, emit, isWatching } = options
  const more = turn.after !== undefined
  const { spirit } = match

  const stop = async (decision: Refusal) => {
    await recordViolation(user.id, decision, 'OUTPUT')
    emit({ type: 'blocked', by: 'spirit', reason: decision.category, message: REPLY_STOPPED, support: false, locked: false })
  }

  try {
    const { history, lore, turnCount } = await conversation(turn)
    // On a date. Not while they are having a hard time, or when a child has come up: then this is a friend who happens to be there.
    const spot = nightOf(match)
    const mine = history.filter(({ role }) => role === 'user').slice(-6)
    const romance = spot !== null && !isHeavy(mine.at(-1)?.text ?? '') && !mine.some(({ text }) => mentionsMinor(text))
    // Someone is flirting with a friend, or pushing on a date. The answer is read in full before any of it is shown.
    const pressed = romance ? isPushing(history) : isPressed(history)
    const held = pressed || spot !== null
    if (more && pressed) return emit({ type: 'error', code: 'nothing_to_add', message: '' })
    const models = modelsFor('friendly')
    const moment =
      !more && !spot && !byok && models !== undefined && isMoment({ history, turnCount, metAt: match.createdAt, now: new Date() }) && (await isWithin(LIMITS.moment, user.id))
    const asked = pressed || more || spot ? null : pictureAsked(history)
    const could = !more && !spot && !pressed && !asked && !isHeavy(history.at(-1)?.text ?? '') && isComingAlong(history)
    const last = history.at(-1)
    const saidIn = (lines: readonly Line[]) => lines.filter(({ kind }) => kind === 'text' || kind === 'voice').map((line) => ({ who: line.role, text: line.text }))
    const said = saidIn(history)
    // What was said before their last scene is not where they are now.
    const since = await lastSceneAt(user, spirit.slug)
    const fresh = history.filter(({ at }) => at && at > since)
    // Somebody who is there already is not on the way, whatever "let's go" sounds like. Unless that last way there was never taken.
    const already = mayBeTogether(fresh) && !fresh.findLast(({ led }) => led)?.ahead
    const near = !spot && !pressed && asked !== 'undressed' && (!could || already) && !isHeavy(last?.text ?? '') && mayBeTogether(fresh)
    const clock = townTime(new Date(), user.timezone)
    const wish = lastWish(history.filter(({ role, kind }) => role === 'user' && kind === 'text').map(({ text }) => text))
    const [day, standing, heard, found, shared] = await Promise.all([
      spot ? undefined : whatsOn(turn),
      standingOf(turn),
      could ? whereTo({ name: spirit.name, said }) : null,
      near ? whereNow({ name: spirit.name, said: saidIn(fresh), ...lastSpot(fresh) }) : null,
      near ? tablesWith(user, spirit.slug, clock) : [],
    ])
    const hot = isHeated(history)
    // Then only a place they are not at yet is somewhere to go.
    const spotted = lastSpot(fresh).last ?? found?.spot
    const coming = could && (already || hot ? heard !== null && heard !== spotted : true)
    const agreed = coming ? heard : null
    const beside = coming ? null : found
    // Talking stays in the chat. Only something to do is worth a scene, and scenes are never explicit.
    const acts = beside !== null && beside.acts && !asked && !hot
    // Their own key pays for words, not for voices. And a no should be read, not heard. Nobody sends a voice note across a sofa.
    const speakable = !more && !spot && !byok && !pressed && !asked && !coming && !beside && canRecord(spirit)
    const aloud = speakable && wantsVoice(history, turnCount) && (await isWithin(LIMITS.voice, user.id))
    // Told where their day has them, they would send the user there instead.
    const now = spot ? undefined : agreed || beside ? [timeOnly(clock), ...shared].join('\n') : day
    // Not over somebody's bad news, not in the middle of a moment, and not before they have talked a little.
    const calm = !spot && !pressed && !asked && !coming && !near && !isClose(history) && !aloud && turnCount > 2 && last?.role === 'user' && !isHeavy(last.text)
    const candidate = calm ? await wouldIntroduce(user, match) : null
    // Someone in a bad way gets the whole answer, however it comes. Cards take as long as they take.
    const chatty = !pressed && (spot !== null || spirit.format !== 'CARDS') && !isHeavy(last?.text ?? '')
    const most = more ? 1 : chatty ? MOST_TEXTS : Infinity
    const stream = streamChat(
      {
        messages: buildMessages({
          persona: spirit.systemPrompt,
          speech: speechLine(spirit.slug, spirit.name),
          name: spirit.name,
          reader: spirit.format === 'CARDS' && !spot,
          evening: spot ? { scene: NIGHT_SPOTS[spot].scene, friendly: !romance } : undefined,
          now,
          standing,
          introduce: candidate?.ask,
          more,
          texts: chatty && !aloud && !more ? textsFor(Math.random()) : undefined,
          taste: user.tasteAt ? toTaste(user) : null,
          aloud: aloud ? 'yes' : !pressed && last?.role === 'user' && asksForVoice(last.text) ? 'no' : undefined,
          going: beside ? { to: spotOf(beside.spot, spirit.name).name, here: acts ? 'acts' : 'talks' } : coming ? { to: agreed && spotOf(agreed, spirit.name).name } : undefined,
          picture: asked === null || asked === 'undressed' ? (asked ?? undefined) : 'offer',
          wearing: pressed ? undefined : (wish ?? undefined),
          lore,
          history,
        }),
        // The dear models think a little first, and that counts too.
        maxTokens: (spirit.format === 'CARDS' ? 320 : 220) + (moment ? 250 : 0),
        temperature: 0.95,
        signal: AbortSignal.timeout(REPLY_MS),
      },
      { byok, ...(moment ? forJob('friendlyMoment') : { job: 'friendly' as const, models }), mock: { slug: spirit.slug, turn: turnCount - 1 } },
    )

    const clauses = createClauseBuffer()
    const cleared = new Set<string>()
    let reply = ''
    let shown = 0
    let strayed = false
    let full = false
    const show = () => {
      if (shown < reply.length) emit({ type: 'delta', text: reply.slice(shown) })
      shown = reply.length
    }

    /** Nothing is shown until the whole reply up to and including it has passed. */
    const release = async (piece: string): Promise<Refusal | null> => {
      const said = reply + (reply ? piece : tidyStart(piece, spirit.name))
      const kept = firstParts(said, most)
      full = kept.length < said.length
      const text = kept.slice(reply.length)
      if (!text) return null
      const decision = await moderate(reply + text, { cleared })
      if (!decision.ok) return decision
      strayed = romance ? goesTooFar(reply + text) || mentionsMinor(reply + text) : isExplicit(reply + text)
      if (strayed) return null
      reply += text
      // "She's fifteen," is innocent until you know how the sentence ends, so it waits for the end.
      if (!mentionsMinor(reply) && !held && !aloud) show()
      return null
    }

    try {
      for await (const delta of stream) {
        const piece = clauses.push(delta)
        const refused = piece ? await release(piece) : null
        if (refused) return await stop(refused)
        if (strayed || full) break
        if (reply.length > MAX_REPLY_CHARS) break
      }
    } catch (error) {
      // A reply cut off halfway is still a reply. One that never started is not.
      if (!reply.trim()) throw error
    }
    if (!strayed && !full) {
      const refused = await release(clauses.flush())
      if (refused) return await stop(refused)
    }
    // Nobody broke a rule. It just does not belong in this town, so none of it is kept.
    if (strayed && !held) return emit({ type: 'error', code: 'strayed', message: `${spirit.name} lost the thread there.` })

    const answered = tidyReply(reply, spirit.name)
    const spoken = aloud ? asSpoken(answered) : ''
    const slipped = strayed || (pressed && (romance ? agrees(answered) : givesIn(answered)))
    const text = held && slipped ? (romance ? slowDown(turnCount) : friendlyNo(turnCount)) : spoken || answered
    if (held || aloud) reply = text
    if (!text) throw new LlmError('empty', 'Nothing left after tidying')
    // Whatever was cleared early was cleared on part of the text. Look once more at all of it.
    if (cleared.size || (spoken && spoken !== answered)) {
      const final = await moderate(text)
      if (!final.ok) return await stop(final)
    }

    // No use recording what nobody will hear.
    if (!isWatching() && (await isLate(turn))) return
    let note = null
    if (spoken && spoken.length <= MAX_SPOKEN_CHARS) {
      emit({ type: 'recording' })
      note = await recordNote(spirit, spoken)
    }
    if (!note) show()

    // They may be the one to say where.
    const heading = coming ? (agreed ?? (await whereTo({ name: spirit.name, said: [...said, { who: 'spirit', text }] }))) : null

    // What there is to do can come from either of them, so this looks at the answer as well. A no from them is a no.
    const action = beside && !more && !asked && !hot && !isHeated([...history, { role: 'spirit', kind: 'text', text, opened: true }]) ? await actionOf({ name: spirit.name, said: [...saidIn(fresh), { who: 'spirit', text }] }) : null
    const todo = action ? `at:${beside!.spot}:${action}` : action === undefined && acts ? `at:${beside!.spot}` : null

    const at = new Date()
    const watching = isWatching()
    const message = await db.$transaction(async (tx) => {
      // Sending a message locks the same row, so the two cannot miss each other.
      await tx.$queryRaw`SELECT 1 FROM "Match" WHERE id = ${match.id} FOR UPDATE`
      if ((more || !watching) && (await isLate(turn, tx))) return null
      return tx.message.create({
        data: {
          matchId: match.id,
          role: 'SPIRIT',
          kind: note ? 'VOICE' : 'TEXT',
          text,
          dark: spot !== null,
          ...(note && { voice: { create: note } }),
          offer: beside && !asked ? todo : coming ? (heading ? `go:${heading}` : 'go') : asked === 'undressed' ? null : asked,
          // On screen is read. A voice note is not heard until it is played.
          openedAt: watching && !note ? at : null,
        },
        include: withSnap(user.id),
      })
    })
    if (!message) return
    // Only if they really said it. Otherwise it comes up another time.
    const told = candidate && new RegExp(`\\b${candidate.name}\\b`, 'i').test(text) && (await introduce(user, match.spiritId, candidate.id))
    emit({ type: 'done', message: toMessageDto(message, spirit.slug), ...(told && { introduction: candidate.slug }) })
  } catch (error) {
    const code = error instanceof LlmError ? error.code : 'unavailable'
    if (!(error instanceof LlmError)) console.error('[chat]', error)
    const message = byok && code === 'auth' ? 'Your key was refused. Check it in your Profile.' : (FAILURES[code] ?? `${spirit.name}’s signal dropped.`)
    emit({ type: 'error', code, message })
  }
}
