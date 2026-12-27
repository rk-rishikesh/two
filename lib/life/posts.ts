import 'server-only'
import { randomUUID } from 'node:crypto'
import { db, isUniqueViolation } from '@/lib/db'
import type { TownScene, TownTwist } from '@/lib/generated/prisma/client'
import { TOPICS, writeThread, type WrittenThread } from '@/lib/life/thread-writer'
import type { Person } from '@/lib/life/writer'
import { thinkingAbout } from '@/lib/llm'
import { listOf } from '@/lib/list-of'
import { minuteOf, sinceSix, type TownTime } from '@/lib/town'
import type { SceneLine } from '@/lib/types'

/**
 * Murmur, the town's own social network, as far as the residents are concerned. Whatever really
 * happened gets posted by somebody it happened to, or somebody who saw it, and the others have
 * something to say about that. Answers come in over the next hour, so there is always one on its way.
 */
type Random = () => number
export type Clock = TownTime & { minute: number }
const HOUR = 3_600_000
const DAY = 1440
const STALE_MS = 5 * 60_000
/** What is older than this is no longer news. */
const NEWS_MS = 6 * HOUR
const PER_LOOK = 3
/** After this nobody scrolls back that far. */
const KEPT_MS = 21 * 24 * HOUR
const CAST = 6

export const minuteNow = ({ day, hour, minute }: Clock) => minuteOf(day, hour, minute)
/** The Monday of that week, on the town's clock. */
export const weekStart = (at: number) => Math.floor((at - 4 * DAY) / (7 * DAY)) * 7 * DAY + 4 * DAY

/** Who has the most hearts, from users and from residents, most first. */
export const lovedBetween = (from: number, to: number) =>
  db.$queryRaw<{ slug: string; hearts: number }[]>`
    SELECT "author" AS slug, SUM(COALESCE(cardinality("lovedBy"), 0) + (SELECT COUNT(*) FROM "TownHeart" h WHERE h."postId" = p."id"))::int AS hearts
    FROM "TownPost" p WHERE "author" IS NOT NULL AND "ready" AND NOT "hidden" AND "at" >= ${from} AND "at" < ${to}
    GROUP BY "author" ORDER BY hearts DESC, slug ASC`

const shuffled = <T,>(items: readonly T[], random: Random) => items.map((item) => ({ item, at: random() })).sort((a, b) => a.at - b.at).map(({ item }) => item)

/** The ones it is about, and a few who would have something to say to that: people they know first. */
async function castFor(slugs: readonly string[], everyone: readonly Person[], random: Random) {
  const known = (list: readonly string[]) => list.flatMap((slug) => everyone.find((person) => person.slug === slug) ?? [])
  const inIt = known(slugs).slice(0, 3)
  const ties = await db.townTie.findMany({ where: { OR: [{ a: { in: [...slugs] } }, { b: { in: [...slugs] } }] }, orderBy: { updatedAt: 'desc' }, take: 40 })
  const friends = shuffled(ties.flatMap(({ a, b }) => [a, b]), random)
  const others = known([...new Set([...friends.slice(0, 2), ...shuffled(everyone.map(({ slug }) => slug), random)])].filter((slug) => !slugs.includes(slug))).slice(0, CAST - inIt.length)
  const all = [...inIt, ...others].map(({ slug }) => slug)
  return { inIt, others, notes: ties.filter(({ a, b }) => all.includes(a) && all.includes(b)).slice(0, 6).map(({ note }) => note) }
}

/** Puts the answers under it, each a few minutes after the one before. */
async function answers(parentId: string, at: number, { replies }: WrittenThread, now: Date, random: Random) {
  const ids = replies.map(() => randomUUID())
  let when = at
  await db.townPost.createMany({
    data: replies.map(({ who, to, text }, index) => {
      when += 1 + Math.floor(random() * (index < 2 ? 4 : 16))
      return { id: ids[index], parentId, toId: to ? ids[to - 1] : null, author: who, text, at: when, ready: true, lovedBy: [], about: [], createdAt: now }
    }),
  })
}

type Start = { key: string; at: number; first: Person; others: Person[]; notes: string[]; about: Parameters<typeof writeThread>[0]['about']; scene?: TownScene }
/** Whoever writes the row first writes the thread, however many servers are looking. */
async function post({ key, at, first, others, notes, about, scene }: Start, now: Date, random: Random): Promise<boolean> {
  let id: string
  try {
    ;({ id } = await db.townPost.create({ data: { key, author: first.slug, at, lovedBy: [], about: scene?.who ?? [], sceneId: scene?.id, plotId: scene?.plotId, createdAt: now }, select: { id: true } }))
  } catch (error) {
    if (isUniqueViolation(error)) return false
    throw error
  }
  try {
    const thread = await thinkingAbout(`post:${id}`, () => writeThread({ first, others, about, notes }))
    if (!thread) throw new Error('nobody wrote it')
    await answers(id, at, thread, now, random)
    await db.townPost.update({ where: { id }, data: { text: thread.post, lovedBy: thread.lovedBy, ready: true } })
    return true
  } catch (error) {
    console.warn('[murmur]', key, error instanceof Error ? error.message : error)
    await db.townPost.deleteMany({ where: { id, ready: false } })
    return false
  }
}

/** The Conductor has spoken. The post is up at once; what people say to it comes when it is written. */
export async function announce(twist: Pick<TownTwist, 'day' | 'brief' | 'about' | 'plotId'>, clock: Clock, now: Date, random: Random, everyone: readonly Person[]) {
  // Up since the morning, so that people whose day is further behind still get to vote.
  const at = Math.min(minuteNow(clock), minuteOf(twist.day, 7))
  const row = await db.townPost.upsert({ where: { key: `twist:${twist.day}` }, create: { key: `twist:${twist.day}`, kind: 'twist', text: twist.brief, at, ready: true, lovedBy: [], about: twist.about, plotId: twist.plotId, createdAt: now }, update: {} })
  const { inIt, others, notes } = await castFor(twist.about, everyone, random)
  const thread = await thinkingAbout(`post:${row.id}`, () => writeThread({ first: null, others: [...inIt, ...others], about: { topic: 'the challenge in the post' }, given: twist.brief, notes })).catch(() => null)
  if (thread) await answers(row.id, at, thread, now, random)
}

export async function announceResult({ day, choice, about, sceneId }: { day: string; choice: string; about: readonly string[]; sceneId: string }, clock: Clock, now: Date) {
  const text = `The town has voted: “${choice}”. ${listOf([...about])} did as they were told. You can hear all of it.`
  await db.townPost.createMany({ data: [{ key: `result:${day}`, kind: 'result', text, at: minuteNow(clock), sceneId, ready: true, lovedBy: [], about: [], createdAt: now }], skipDuplicates: true })
}

/** On the first look of a new week, whoever got the most hearts in the last one wins the golden ticket. */
async function crown(clock: Clock, now: Date, everyone: readonly Person[]) {
  const week = weekStart(minuteNow(clock))
  const key = `crown:${week}`
  if (await db.townPost.findUnique({ where: { key }, select: { id: true } })) return
  const [best] = await lovedBetween(week - 7 * DAY, week)
  const winner = everyone.find(({ slug }) => slug === best?.slug)
  if (!winner || !best.hearts) return
  const text = `Last week you loved ${winner.name} the most: ${best.hearts} ${best.hearts === 1 ? 'heart' : 'hearts'}. The golden ticket is theirs. The next big story in this town will be about ${winner.name}. Hearts are back to zero. Choose well.`
  await db.townPost.createMany({ data: [{ key, kind: 'crown', text, at: minuteNow(clock), ready: true, lovedBy: [], about: [winner.slug], createdAt: now }], skipDuplicates: true })
}

/** Who holds a golden ticket that has not been used yet. */
export async function ticketHolder(now: Date): Promise<string | null> {
  const last = await db.townPost.findFirst({ where: { kind: 'crown', createdAt: { gte: new Date(now.getTime() - 14 * 24 * HOUR) } }, orderBy: { at: 'desc' } })
  if (!last?.about[0]) return null
  const used = await db.townPlot.findFirst({ where: { who: { has: last.about[0] }, createdAt: { gte: last.createdAt } }, select: { id: true } })
  return used ? null : last.about[0]
}

/** One look at what there is to post about. Returns how many new posts there are. */
export async function gossip(clock: Clock, now: Date, random: Random, everyone: readonly Person[]): Promise<number> {
  await db.townPost.deleteMany({ where: { OR: [{ ready: false, createdAt: { lt: new Date(now.getTime() - STALE_MS) } }, { parentId: null, createdAt: { lt: new Date(now.getTime() - KEPT_MS) } }] } })
  await crown(clock, now, everyone)

  const present = minuteNow(clock)
  const photos = await db.story.findMany({ where: { scope: 'town', status: 'READY', caption: { not: null }, createdAt: { gte: new Date(now.getTime() - 3 * HOUR), lte: now } }, orderBy: { createdAt: 'desc' }, take: 4, include: { spirit: { select: { slug: true, origin: true } } } })
  await db.townPost.createMany({ data: photos.filter(({ spirit }) => spirit.origin === 'TOWN').map(({ id, caption, spirit }) => ({ key: `story:${id}`, kind: 'photo', author: spirit.slug, text: caption!, at: present, storyId: id, ready: true, lovedBy: [], about: [], createdAt: now })), skipDuplicates: true })

  const [scenes, latest] = await Promise.all([
    db.townScene.findMany({ where: { ready: true, createdAt: { gte: new Date(now.getTime() - NEWS_MS) } }, orderBy: { createdAt: 'desc' }, take: 20 }),
    db.townPost.findMany({ where: { parentId: null }, orderBy: { at: 'desc' }, take: 60, select: { key: true, author: true } }),
  ])
  const keys = new Set(latest.map(({ key }) => key))
  const lately = latest.slice(0, 3).map(({ author }) => author)
  const news = scenes.filter(({ id, who }) => !keys.has(`scene:${id}`) && who.some((slug) => everyone.some((person) => person.slug === slug))).slice(0, PER_LOOK)
  const starts: Start[] = []
  for (const scene of news) {
    const { inIt, others, notes } = await castFor(scene.who, everyone, random)
    // Mostly their own side of it. Now and then somebody else could not keep it to themselves.
    const rested = inIt.filter(({ slug }) => !lately.includes(slug))
    const [first] = random() < 0.2 && others.length ? others : rested.length ? shuffled(rested, random) : inIt
    const isNow = scene.day === clock.day && scene.hour === clock.hour
    const at = isNow ? present : Math.min(present, minuteOf(scene.day, scene.hour, 10 + Math.floor(random() * 45)))
    starts.push({ key: `scene:${scene.id}`, at, first, others: [...inIt, ...others].filter((person) => person !== first), notes, about: { happened: scene.happened, lines: scene.lines as SceneLine[] }, scene })
  }
  // Every other hour somebody posts just because. Not while the town is asleep.
  const talk = `talk:${clock.day}:${clock.hour}`
  if (starts.length < PER_LOOK && sinceSix(clock.hour) < 18 && sinceSix(clock.hour) % 2 === 1 && !keys.has(talk) && everyone.length) {
    const rested = everyone.filter(({ slug }) => !latest.slice(0, 12).some(({ author }) => author === slug))
    const [first] = shuffled(rested.length ? rested : everyone, random)
    const { others, notes } = await castFor([first.slug], everyone, random)
    starts.push({ key: talk, at: present, first, others, notes, about: { topic: TOPICS[Math.floor(random() * TOPICS.length)] } })
  }
  const done = await Promise.all(starts.map((start) => post(start, now, random)))
  return done.filter(Boolean).length
}
