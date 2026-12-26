import 'server-only'
import { findMatch, touchMatch } from '@/lib/activity'
import { deckOf, draw } from '@/lib/cards'
import { db } from '@/lib/db'
import { toMessageDto, withSnap } from '@/lib/dto'
import type { User } from '@/lib/generated/prisma/client'
import { ApiError } from '@/lib/http'
import { dayIn } from '@/lib/streaks'
import type { MessageDto } from '@/lib/types'

/** Lays cards face down in the thread. There is one daily card per day, so asking again finds the same one. */
export async function drawCards(user: User, slug: string, spread: 'daily' | 'three'): Promise<{ message: MessageDto; drawn: boolean }> {
  const match = await findMatch(user, slug)
  const deck = deckOf(match.spirit.deck)
  if (match.spirit.format !== 'CARDS' || !deck) throw new ApiError(400, 'no_cards', `${match.spirit.name} doesn’t read cards.`)

  return db.$transaction(async (tx) => {
    const now = new Date()
    // Locks the match first, so two quick taps cannot both draw today's card.
    await touchMatch(tx, match, user, 'CHAT_OPENED', now)
    if (spread === 'daily') {
      const singles = await tx.message.findMany({
        where: { matchId: match.id, kind: 'CARDS', createdAt: { gt: new Date(now.getTime() - 48 * 3_600_000) } },
        orderBy: { createdAt: 'desc' },
        include: withSnap(user.id),
      })
      const today = singles.find((message) => message.cards.length === 1 && dayIn(user.timezone, message.createdAt) === dayIn(user.timezone, now))
      if (today) return { message: toMessageDto(today, slug), drawn: false }
    }
    const message = await tx.message.create({
      data: { matchId: match.id, role: 'SPIRIT', kind: 'CARDS', cards: draw(deck, spread === 'daily' ? 1 : 3), createdAt: now },
      include: withSnap(user.id),
    })
    return { message: toMessageDto(message, slug), drawn: true }
  })
}
