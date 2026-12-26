import 'server-only'
import { db, type Tx } from '@/lib/db'
import type { Match, Prisma, User } from '@/lib/generated/prisma/client'
import type { MatchEvent } from '@/lib/generated/prisma/enums'
import { ApiError } from '@/lib/http'
import { advanceStreak, currentStreak, dayIn } from '@/lib/streaks'
import type { StreakDto } from '@/lib/types'

/** The town's own people, and this user's. Somebody else's do not exist as far as they can tell. */
export const visibleTo = (user: Pick<User, 'id'>) => ({ active: true, OR: [{ ownerId: null }, { ownerId: user.id }] }) satisfies Prisma.SpiritWhereInput

/** The same without the people of After Dark, who are never seen in town. */
export const townFor = (user: Pick<User, 'id'>) => ({ ...visibleTo(user), origin: { not: 'NIGHT' } }) satisfies Prisma.SpiritWhereInput

export async function findMatch(user: User, slug: string) {
  const match = await db.match.findFirst({ where: { userId: user.id, spirit: { slug, ...visibleTo(user) } }, include: { spirit: true } })
  if (!match) throw new ApiError(404, 'not_bound', 'You haven’t bonded with this Spirit yet.')
  return match
}

export const streakOf = (match: Match, user: User, now = new Date()): StreakDto =>
  currentStreak({ count: match.streakCount, day: match.streakDay }, dayIn(user.timezone, now))

/** Records that the user did something, which keeps the streak and the inbox order honest. */
export async function touchMatch(tx: Tx, match: Match, user: User, event: MatchEvent, now = new Date()): Promise<Match> {
  const streak = advanceStreak({ count: match.streakCount, day: match.streakDay }, dayIn(user.timezone, now))
  return tx.match.update({
    where: { id: match.id },
    data: { streakCount: streak.count, streakDay: streak.day, lastEvent: event, lastEventAt: now, ...(event.endsWith('_SENT') && { saidAt: now }) },
  })
}
