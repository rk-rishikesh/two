import 'server-only'
import { visibleTo } from '@/lib/activity'
import { db, isUniqueViolation, type Tx } from '@/lib/db'
import { levelOf, MOMENTS, type Level, type Moment } from '@/lib/friendship'
import type { Match, Spirit, User } from '@/lib/generated/prisma/client'
import { plansOn } from '@/lib/life/plans'
import { dayIn } from '@/lib/streaks'
import { tasteScore, toTaste } from '@/lib/taste'
import { PLACES, townTime, whereIs } from '@/lib/town'
import type { IntroductionDto } from '@/lib/types'

/** Counts what just happened. `match` has to be fresh from this transaction, or two at once count double. */
export async function grow(tx: Tx, match: Match, user: Pick<User, 'timezone'>, moments: readonly Moment[], now = new Date()): Promise<{ match: Match; reached: Level | null }> {
  const today = dayIn(user.timezone, now)
  const done = match.closeDay === today ? match.closeDone : []
  const fresh = [...new Set(moments)].filter((moment) => !done.includes(moment))
  if (!fresh.length) return { match, reached: null }
  const closeness = match.closeness + fresh.reduce((sum, moment) => sum + MOMENTS[moment], 0)
  const updated = await tx.match.update({ where: { id: match.id }, data: { closeness, closeDay: today, closeDone: [...done, ...fresh] } })
  const level = levelOf(closeness)
  return { match: updated, reached: level > levelOf(match.closeness) ? level : null }
}

/** For things that happen outside a chat. Does nothing for someone they have not met. Says who came a step closer. */
export function growWith(user: User, slugs: readonly string[], moment: Moment, now = new Date()): Promise<{ slug: string; level: Level }[]> {
  return db.$transaction(async (tx) => {
    const { count } = await tx.match.updateMany({ where: { userId: user.id, spirit: { slug: { in: [...slugs] } } }, data: { closeness: { increment: 0 } } })
    if (!count) return []
    const closer = []
    // Locked by the line above, so this is the latest there is.
    for (const match of await tx.match.findMany({ where: { userId: user.id, spirit: { slug: { in: [...slugs] } } }, include: { spirit: { select: { slug: true } } } })) {
      const { reached } = await grow(tx, match, user, [moment], now)
      if (reached) closer.push({ slug: match.spirit.slug, level: reached })
    }
    return closer
  })
}

const DAY_MS = 86_400_000

/** Whether they are asking this person about something that really happened to them. */
export async function asksAboutTown(slug: string, text: string, now = new Date()): Promise<boolean> {
  const scenes = await db.townScene.findMany({ where: { ready: true, who: { has: slug }, createdAt: { gte: new Date(now.getTime() - 2 * DAY_MS) } }, select: { who: true } })
  const others = [...new Set(scenes.flatMap(({ who }) => who))].filter((other) => other !== slug)
  if (!others.length) return false
  const names = await db.spirit.findMany({ where: { slug: { in: others } }, select: { name: true } })
  return names.some(({ name }) => new RegExp(`\\b${name}\\b`, 'i').test(text))
}

const STANDING: Record<Level, string> = {
  0: 'You have only just met. You are friendly, and a little guarded: your opinions and your day, nothing private. Do not act as if you know them.',
  1: 'You know their face by now. You are easier with them, and tease a little. Nothing too private yet.',
  2: 'You are friends. You are relaxed and honest, you take their side, and you say so when you think they are wrong. Now and then you tell them something you would not tell just anyone, one piece at a time.',
  3: 'They are one of your closest friends here. You save them a seat, you have running jokes made of things really said in this chat, and you ask their advice about your own life and what is going on in it.',
}

type Two = { user: User; match: { spiritId: string; closeness: number; spirit: Pick<Spirit, 'name'> } }

/** Who sent them, if anybody did. */
export const senderOf = async (user: Pick<User, 'id'>, spiritId: string) => (await db.introduction.findUnique({ where: { userId_spiritId: { userId: user.id, spiritId } }, include: { by: { select: { name: true } } } }))?.by.name ?? null

/** How things stand between them, for the prompt. */
export async function standingOf({ user, match }: Two): Promise<string> {
  const sender = await senderOf(user, match.spiritId)
  return [
    `YOU AND THEM: ${STANDING[levelOf(match.closeness)]} Let it show and never name it. Never be possessive, and never make them feel bad about being away or about their other friends.`,
    ...(sender ? [`You met because ${sender} sent them to you, and spoke well of them. That counts for something with you.`] : []),
  ].join('\n')
}

export type Candidate = { id: string; slug: string; name: string; ask: string }

/**
 * Someone this person would introduce them to: one for each step they have grown closer, and one a
 * day from anybody at all. Only people they get on with.
 */
export async function wouldIntroduce(user: User, match: Match & { spirit: Spirit }, now = new Date(), random: () => number = Math.random): Promise<Candidate | null> {
  const level = levelOf(match.closeness)
  if (!level) return null
  const given = await db.introduction.findMany({ where: { userId: user.id }, select: { byId: true, spiritId: true, createdAt: true } })
  const today = dayIn(user.timezone, now)
  if (given.filter(({ byId }) => byId === match.spiritId).length >= level || given.some(({ createdAt }) => dayIn(user.timezone, createdAt) === today)) return null

  const taste = toTaste(user)
  const { slug } = match.spirit
  const time = townTime(now, user.timezone)
  const [people, ties, plans] = await Promise.all([
    db.spirit.findMany({ where: { origin: 'TOWN', ...visibleTo(user), id: { notIn: [match.spiritId, ...given.map(({ spiritId }) => spiritId)] }, matches: { none: { userId: user.id } } } }),
    db.townTie.findMany({ where: { OR: [{ a: slug }, { b: slug }] } }),
    plansOn(time.day),
  ])
  const tieWith = (other: string) => ties.find(({ a, b }) => a === other || b === other)
  const [best] = people
    .filter((person) => (tieWith(person.slug)?.warmth ?? 0) >= 0)
    .map((person) => ({ person, score: (tieWith(person.slug) ? 30 + (tieWith(person.slug)!.warmth ?? 0) * 3 : 0) + tasteScore(person, taste) + random() * 15 }))
    .sort((a, b) => b.score - a.score)
  if (!best) return null
  const { person } = best
  const tie = tieWith(person.slug)
  const doing = whereIs(person, time, plans)
  return {
    id: person.id,
    slug: person.slug,
    name: person.name,
    ask: `RIGHT NOW: answer them first. Then, in one more sentence, tell them they would get on with ${person.name}, and why, going by what you know of both. ${person.name}: ${person.tagline}${tie ? ` Between you and ${person.name}: ${tie.note}` : ''}${doing ? ` ${person.name} is at ${PLACES[doing.place].name} now, ${doing.doing}.` : ''} Use the name ${person.name}, and say to mention that you sent them. Make it sound like it just occurred to you.`,
  }
}

/** Keeps the introduction. False when somebody else got there first. */
export async function introduce(user: User, byId: string, spiritId: string): Promise<boolean> {
  try {
    await db.introduction.create({ data: { userId: user.id, byId, spiritId } })
    return true
  } catch (error) {
    if (isUniqueViolation(error)) return false
    throw error
  }
}

/** People they were told about and have not gone to see yet, newest first. */
export async function introductionsFor(user: User): Promise<IntroductionDto[]> {
  const rows = await db.introduction.findMany({
    where: { userId: user.id, spirit: { ...visibleTo(user), matches: { none: { userId: user.id } } } },
    orderBy: { createdAt: 'desc' },
    take: 30,
    include: { by: { select: { slug: true, name: true } }, spirit: { select: { slug: true } } },
  })
  return rows.map(({ by, spirit }) => ({ by: by.slug, slug: spirit.slug }))
}
