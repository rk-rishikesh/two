import 'server-only'
import { homeOf, NIGHT_SPOTS } from '@/lib/after-dark'
import { conversation, whatsOn } from '@/lib/chat'
import { isNagging, lateOpener, openerFor, timeOnly } from '@/lib/chat/openers'
import { buildMessages, isPressed, isPushing, tidyReply } from '@/lib/chat/prompt'
import { db } from '@/lib/db'
import { standingOf } from '@/lib/friends'
import { levelOf } from '@/lib/friendship'
import type { Match, Spirit, User } from '@/lib/generated/prisma/client'
import { aiMode, complete, forJob } from '@/lib/llm'
import { isWithin, LIMITS } from '@/lib/rate-limit'
import { moderate } from '@/lib/safety'
import { goesTooFar, isComeOn, mentionsMinor } from '@/lib/safety/rules'
import { toTaste } from '@/lib/taste'
import { townTime } from '@/lib/town'
import { speechLine } from '@/lib/speech'

/**
 * Characters who text first. The rules are the ones a decent friend keeps: not at night, not twice
 * without an answer, and not to someone who stopped coming by. The people of After Dark keep the same
 * ones, but the evening is when they are up.
 */
const MINUTE = 60_000
const HOUR = 60 * MINUTE
/** How long after the user last said something to them. The very first time is sooner. */
const SOON_MS = 45 * MINUTE
const LATER_MS = 4 * HOUR
/** Between texts from anyone at all. */
const APART_MS = 3 * HOUR
const GONE_MS = 7 * 24 * HOUR
/** By the user's own clock: from the first hour up to, not including, the last. */
const AWAKE = [9, 22] as const
/** For whoever they met in After Dark. */
const OUT_LATE = [21, 24] as const
/** Per look, so that texts do not land exactly on the hour they became possible. */
const CHANCE = 0.25
const MAX_CHARS = 300

type Candidate = Match & { user: User; spirit: Spirit }

/** One look around town. Called every few minutes; `random` is only passed by tests. */
export async function textFirst(now = new Date(), random: () => number = Math.random): Promise<number> {
  if (aiMode() !== 'live') return 0
  const matches = await db.match.findMany({
    where: {
      saidAt: { gte: new Date(now.getTime() - GONE_MS), lte: new Date(now.getTime() - SOON_MS) },
      // One that was never answered was the last one.
      OR: [{ textedAt: null }, { textedAt: { lt: db.match.fields.saidAt } }],
      user: { textsFirst: true, lockedAt: null },
      spirit: { active: true },
      // Nobody from After Dark ever writes to somebody who has not said they are an adult.
      NOT: { spirit: { origin: 'NIGHT' }, user: { ageConfirmedAt: null } },
    },
    include: { user: true, spirit: true },
    orderBy: { saidAt: 'desc' },
    take: 1000,
  })
  const byUser = Map.groupBy(matches, (match) => match.userId)
  let sent = 0
  for (const theirs of byUser.values()) {
    if (random() >= CHANCE) continue
    try {
      if (await textOne(theirs, now, random)) sent++
    } catch (error) {
      console.warn('[first text]', error instanceof Error ? error.message : error)
    }
  }
  return sent
}

async function textOne(matches: Candidate[], now: Date, random: () => number): Promise<boolean> {
  const { user } = matches[0]
  const { hour } = townTime(now, user.timezone)
  if (!user.timezone) return false
  const isUp = ({ spirit }: Candidate) => {
    const [from, until] = homeOf(spirit) ? OUT_LATE : AWAKE
    return hour >= from && hour < until
  }
  const ready = matches.filter((match) => isUp(match) && now.getTime() - match.saidAt!.getTime() >= (match.textedAt ? LATER_MS : SOON_MS))
  if (!ready.length) return false

  const [{ _max: latest }, rough] = await Promise.all([
    db.match.aggregate({ where: { userId: user.id }, _max: { textedAt: true } }),
    // After a bad moment, a cheerful line about soup is the wrong thing to get.
    db.safetyEvent.findFirst({ where: { userId: user.id, category: 'SELF_HARM', createdAt: { gte: new Date(now.getTime() - 24 * HOUR) } }, select: { id: true } }),
  ])
  if (rough || (latest.textedAt && now.getTime() - latest.textedAt.getTime() < APART_MS)) return false

  // The closer they are, the likelier it is them.
  const likely = ready.flatMap((match) => Array<Candidate>(1 + levelOf(match.closeness)).fill(match))
  const match = likely[Math.floor(random() * likely.length)]
  const lines = await db.message.findMany({ where: { matchId: match.id, kind: { in: ['TEXT', 'VOICE'] } }, orderBy: { createdAt: 'desc' }, take: 1, select: { role: true, openedAt: true } })
  // Something of theirs is still unread, or a reply is owed: that comes first.
  if (lines[0] && (lines[0].role === 'USER' || !lines[0].openedAt)) return false
  if (!(await isWithin(LIMITS.textFirst, user.id))) return false

  // Whoever writes this row first sends it, however many servers are looking.
  const mine = { id: match.id, saidAt: match.saidAt }
  const { count } = await db.match.updateMany({ where: { ...mine, textedAt: match.textedAt }, data: { textedAt: now } })
  if (!count) return false
  try {
    const text = await write(match, now, random)
    if (text) {
      return await db.$transaction(async (tx) => {
        // They may have started talking while this was being written.
        const still = await tx.match.updateMany({ where: { ...mine, textedAt: now }, data: { textedAt: now } })
        if (!still.count) return false
        await tx.message.create({ data: { matchId: match.id, role: 'SPIRIT', kind: 'TEXT', text } })
        return true
      })
    }
  } catch (error) {
    await db.match.updateMany({ where: { ...mine, textedAt: now }, data: { textedAt: match.textedAt } })
    throw error
  }
  await db.match.updateMany({ where: { ...mine, textedAt: now }, data: { textedAt: match.textedAt } })
  return false
}

const TAKES = 2

/** Null when it should not be sent. */
async function write(match: Candidate, now: Date, random: () => number): Promise<string | null> {
  const { user, spirit } = match
  const turn = { user, match }
  const [{ history, lore }, standing] = await Promise.all([conversation(turn), standingOf(turn)])
  const spot = homeOf(spirit)
  // They were asked to stop flirting, or to slow down, last time. Leave it to them to start again.
  if (spot ? isPushing(history) || history.some((line) => mentionsMinor(line.text)) : isPressed(history)) return null
  for (let take = 0; take < TAKES; take++) {
    const opener = spot ? lateOpener(random) : openerFor(random)
    const answer = await complete(
      {
        messages: buildMessages({
          persona: spirit.systemPrompt,
          speech: speechLine(spirit.slug, spirit.name, { typed: true }),
          name: spirit.name,
          reader: spirit.format === 'CARDS' && !spot,
          evening: spot ? { scene: NIGHT_SPOTS[spot].scene, away: true } : undefined,
          now: spot ? undefined : opener.here ? await whatsOn(turn, now) : timeOnly(townTime(now, user.timezone)),
          taste: user.tasteAt ? toTaste(user) : null,
          standing,
          first: opener.about,
          lore,
          history,
        }),
        maxTokens: 140,
        temperature: 0.95,
        signal: AbortSignal.timeout(30_000),
      },
      forJob('friendly'),
    )
    const text = tidyReply(answer, spirit.name)
    if (!text || text.length > MAX_CHARS || isNagging(text) || history.some((line) => line.role === 'spirit' && line.text === text)) continue
    // Nobody asked for this one, so it stays clean. A date may flirt, and goes no further than it would in person.
    if ((spot ? goesTooFar(text) : isComeOn(text)) || mentionsMinor(text) || !(await moderate(text)).ok) continue
    return text
  }
  return null
}

const LOOK_EVERY_MS = 5 * MINUTE
const running = globalThis as unknown as { firstTexts?: NodeJS.Timeout }

/** Started once per server, from instrumentation.ts. */
export function startFirstTexts() {
  clearInterval(running.firstTexts)
  let busy = false
  running.firstTexts = setInterval(async () => {
    if (busy) return
    busy = true
    try {
      await textFirst()
    } catch (error) {
      console.warn('[first text]', error instanceof Error ? error.message : error)
    } finally {
      busy = false
    }
  }, LOOK_EVERY_MS)
  running.firstTexts.unref()
}
