import 'server-only'
import { db } from '@/lib/db'
import { pickOne, pickSome, randomDna, type Random } from '@/lib/dna'
import type { User } from '@/lib/generated/prisma/client'
import { aiMode } from '@/lib/llm'
import { begin } from '@/lib/people'
import { isWithin, LIMITS } from '@/lib/rate-limit'
import { canDraw } from '@/lib/snap-image'
import { toTaste, VIBES } from '@/lib/taste'

/**
 * Every few days somebody new gets off the bus, for one user only. They share a thing or two with
 * that user and with whoever that user talks to most. It only happens when the user comes back, so
 * nobody is made for people who left.
 */
const DAY = 24 * 3_600_000
/** After signing up, and then between one and the next. */
const FIRST_MS = DAY
const APART_MS = 3 * DAY
/** Nobody else comes while this many are still waiting to be met. */
const UNMET = 2
/** Past this the town is busy enough. */
const MOST = 12

/** Books them a seat if it is time, and returns who still has to be made. */
export async function bookArrival(user: User, now = new Date(), random: Random = Math.random): Promise<string | null> {
  if (aiMode() !== 'live' || !canDraw() || !user.tasteAt || user.lockedAt || now.getTime() - user.createdAt.getTime() < FIRST_MS) return null
  const own = await db.spirit.findMany({ where: { ownerId: user.id }, select: { name: true, origin: true, createdAt: true, _count: { select: { matches: true } } } })
  const arrivals = own.filter(({ origin }) => origin === 'ARRIVAL')
  const last = Math.max(0, ...arrivals.map(({ createdAt }) => createdAt.getTime()))
  if (now.getTime() - last < APART_MS || arrivals.length >= MOST || arrivals.filter(({ _count }) => !_count.matches).length >= UNMET) return null
  if (!(await isWithin(LIMITS.makeTown, 'all'))) return null

  const [favourites, town] = await Promise.all([
    db.match.findMany({ where: { userId: user.id, saidAt: { not: null } }, orderBy: { streakCount: 'desc' }, take: 3, select: { spirit: { select: { vibes: true } } } }),
    db.spirit.findMany({ where: { origin: 'TOWN' }, select: { name: true } }),
  ])
  const taste = toTaste(user)
  const known = VIBES.map(({ id }) => id)
  const liked = known.filter((id) => taste?.vibes.includes(id) || favourites.some(({ spirit }) => spirit.vibes.includes(id)))
  // Two things in common, and one that is new to them.
  const shared = pickSome(liked, 2, random)
  const vibes = [...shared, ...pickSome(known.filter((id) => !liked.includes(id)), 3 - shared.length, random)]
  const gender = taste?.meets.length ? pickOne(taste.meets, random) : undefined
  const dna = randomDna({ vibes, ...(gender && { gender }) }, random, [...own, ...town].map(({ name }) => name))
  // The same visit from two tabs books the same seat.
  return begin(user, dna, 'ARRIVAL', `new-${user.id.replaceAll('-', '').slice(0, 20)}-${Math.floor(now.getTime() / DAY)}`, now)
}
