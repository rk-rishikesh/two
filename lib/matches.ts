import 'server-only'
import { findMatch, streakOf, visibleTo } from '@/lib/activity'
import { nightOf } from '@/lib/after-dark'
import { deckOf, draw } from '@/lib/cards'
import { db, isUniqueViolation } from '@/lib/db'
import { toMessageDto, toSnapDto, withSnap } from '@/lib/dto'
import type { Prisma, Spirit, User } from '@/lib/generated/prisma/client'
import type { MatchEvent } from '@/lib/generated/prisma/enums'
import { introductionsFor, senderOf } from '@/lib/friends'
import { levelOf, VOUCHED } from '@/lib/friendship'
import { hello } from '@/lib/hello'
import { ApiError } from '@/lib/http'
import { settleStaleSnaps } from '@/lib/snaps'
import { dayIn } from '@/lib/streaks'
import { lastTableWith } from '@/lib/tables'
import type { InboxRow, RowStatus, ThreadDto, Waiting } from '@/lib/types'

/** What is waiting the moment you meet: a text and a voice note, or a card face down. */
function firstMessages(spirit: Spirit, opening: string, now: Date): Prisma.MessageCreateWithoutMatchInput[] {
  const lines: Omit<Prisma.MessageCreateWithoutMatchInput, 'role'>[] = [{ kind: 'TEXT', text: opening }]
  const deck = deckOf(spirit.deck)
  // Nobody recorded a line for people made in the app.
  if (spirit.format === 'MESSENGER' && !spirit.ownerId) lines.push({ kind: 'VOICE', text: spirit.voiceLine })
  if (spirit.format === 'CARDS' && deck) lines.push({ kind: 'CARDS', cards: draw(deck, 1) })
  // Spaced out so they always play in this order.
  return lines.map((line, index) => ({ ...line, role: 'SPIRIT', createdAt: new Date(now.getTime() + index) }))
}

/** Sparks always land. The first message is waiting before this returns. Safe to call twice. */
export async function bond(user: User, slug: string, { quiet = false }: { /** They met in After Dark, so nobody waits for a daytime hello. */ quiet?: boolean } = {}): Promise<{ created: boolean }> {
  const spirit = await db.spirit.findFirst({ where: { slug, ...visibleTo(user) } })
  if (!spirit) throw new ApiError(404, 'no_spirit', 'That Spirit has left the district.')

  if (await db.match.findUnique({ where: { userId_spiritId: { userId: user.id, spiritId: spirit.id } }, select: { id: true } })) return { created: false }
  const [opening, sender, sat] = await Promise.all([quiet ? spirit.greeting : hello(user, spirit), senderOf(user, spirit.id), lastTableWith(user, spirit.slug)])
  const now = new Date()
  try {
    await db.match.create({
      data: {
        userId: user.id,
        spiritId: spirit.id,
        streakCount: 1,
        closeness: sender || sat ? VOUCHED : 0,
        streakDay: dayIn(user.timezone, now),
        lastEventAt: now,
        messages: { create: firstMessages(spirit, opening, now) },
      },
    })
    return { created: true }
  } catch (error) {
    if (isUniqueViolation(error)) return { created: false }
    throw error
  }
}

const READ_STATUS: Record<MatchEvent, RowStatus> = {
  BONDED: 'bonded',
  SNAP_OPENED: 'opened',
  VOICE_PLAYED: 'opened',
  CHAT_OPENED: 'opened',
  CHAT_SENT: 'delivered',
  SNAP_SENT: 'delivered',
}

export async function getInbox(user: User): Promise<InboxRow[]> {
  const now = new Date()
  await settleStaleSnaps(user.id, now)
  const matches = await db.match.findMany({
    where: { userId: user.id, spirit: visibleTo(user) },
    include: {
      spirit: { select: { slug: true, district: true, format: true } },
      messages: { where: { role: 'SPIRIT', openedAt: null }, orderBy: { createdAt: 'asc' }, include: withSnap(user.id) },
    },
  })

  return matches
    .map((match) => {
      const slug = match.spirit.slug
      const night = nightOf(match)
      // The other side of the chat is not on screen, so nothing there is announced.
      const unread = match.messages.filter(({ dark }) => dark === (night !== null))
      const ready = unread.flatMap((message) => {
        const snap = message.kind === 'SNAP' ? toSnapDto(message, slug) : null
        return snap?.status === 'ready' ? [snap] : []
      })
      const waiting: Waiting[] = []
      if (unread.some((message) => message.kind === 'CARDS')) waiting.push('cards')
      if (unread.some((message) => message.kind === 'VOICE')) waiting.push('voice')
      if (unread.some((message) => message.kind === 'TEXT') || ready.length) waiting.push('chat')
      const latest = unread.reduce((at, message) => Math.max(at, message.createdAt.getTime()), match.lastEventAt.getTime())
      return {
        slug,
        status: waiting.length ? (`new-${waiting[0]}` as const) : READ_STATUS[match.lastEvent],
        at: new Date(latest).toISOString(),
        alsoNew: waiting.slice(1),
        level: levelOf(match.closeness),
        streak: streakOf(match, user, now),
        preview: unread.findLast((message) => message.kind === 'TEXT')?.text?.replaceAll('*', '').slice(0, 140) ?? null,
        night,
      }
    })
    .sort((a, b) => b.at.localeCompare(a.at))
}

export async function getThread(user: User, slug: string): Promise<ThreadDto> {
  const now = new Date()
  await settleStaleSnaps(user.id, now)
  const match = await findMatch(user, slug)
  const night = nightOf(match)
  const [messages, loreCount, introductions] = await Promise.all([
    db.message.findMany({
      where: { matchId: match.id, dark: night !== null },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: withSnap(user.id),
    }),
    db.vaultItem.count({ where: { userId: user.id, spiritId: match.spiritId, kind: 'LORE' } }),
    introductionsFor(user),
  ])
  return {
    slug,
    night,
    level: levelOf(match.closeness),
    streak: streakOf(match, user, now),
    messages: messages.reverse().map((message) => toMessageDto(message, slug)),
    loreCount,
    introduction: night ? null : (introductions.find(({ by }) => by === slug)?.slug ?? null),
  }
}

/** Chats count as read once they are on screen. Snaps and voice notes only when opened. */
export async function markSeen(user: User, slug: string, ids: string[]) {
  const match = await findMatch(user, slug)
  const { count } = await db.message.updateMany({
    where: { id: { in: ids }, matchId: match.id, role: 'SPIRIT', kind: 'TEXT', openedAt: null },
    data: { openedAt: new Date() },
  })
  if (count) await db.match.update({ where: { id: match.id }, data: { lastEvent: 'CHAT_OPENED', lastEventAt: new Date() } })
}
