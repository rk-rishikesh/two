import 'server-only'
import { db, isUniqueViolation } from '@/lib/db'
import { env } from '@/lib/env'
import type { Prisma } from '@/lib/generated/prisma/client'
import { aiMode, thinkingAbout } from '@/lib/llm'
import { caseToFind, openCase, weekOf } from '@/lib/cases'
import { plansOn } from '@/lib/life/plans'
import { pickMeeting, TWISTS, type Meeting } from '@/lib/life/meetings'
import { canDate, couplesFrom } from '@/lib/life/plots'
import { conclude, forkFor, startPlot, tellNext, type Play } from '@/lib/life/storylines'
import { announce, announceResult, gossip } from '@/lib/life/posts'
import { castTwist, writeTwist } from '@/lib/life/twists'
import { writeDays, writeScene, type Person, type Present } from '@/lib/life/writer'
import { sinceSix, townTime, whereIs, type PlaceId, type TownTime } from '@/lib/town'

/**
 * The town living its own life. A few storylines run at a time (lib/life/storylines.ts). Between
 * their chapters residents run into each other where they happen to be, talk, fall out, make up and
 * make plans. What comes of it is remembered: by them and by the map, and they post about it
 * (lib/life/posts.ts). Nobody has to be watching, but somebody has to have been here lately.
 *
 * Everyone sees the town by their own clock, so it is written for whoever's day is furthest along,
 * and reaches the others when their clock gets there.
 */
const HOUR = 3_600_000
/** Who did the thinking is kept for a month. */
const BOOKS_KEPT_MS = 30 * 24 * HOUR
const AWAKE_FOR_MS = 3 * 24 * HOUR
/** A server that was off fills in this many hours, one meeting each. */
const CATCH_UP = 8
const PER_LOOK = 3
/** After this, whoever was writing it is gone. */
const STALE_MS = 5 * 60_000
/** Votes close at seven in the evening, and never sooner than this. */
const VOTE_HOUR = sinceSix(19)
const VOTE_MS = 2 * HOUR

type Random = () => number
type Clock = TownTime & { minute: number }

export const townLives = () => env.townLife && aiMode() === 'live' && env.provider === 'chutes'

/** Whoever's day is furthest along, among people who were here lately. */
async function clockOf(now: Date): Promise<Clock | null> {
  const users = await db.user.findMany({ where: { seenAt: { gte: new Date(now.getTime() - AWAKE_FOR_MS) }, lockedAt: null }, distinct: ['timezone'], select: { timezone: true } })
  const minuteIn = (timeZone: string | null) => {
    try {
      return Number(new Intl.DateTimeFormat('en-GB', { timeZone: timeZone ?? 'UTC', minute: '2-digit' }).format(now))
    } catch {
      return now.getUTCMinutes()
    }
  }
  const clocks = users.map(({ timezone }) => ({ ...townTime(now, timezone), minute: minuteIn(timezone) }))
  const reading = ({ day, hour, minute }: Clock) => `${day} ${String(sinceSix(hour)).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
  return clocks.sort((a, b) => reading(b).localeCompare(reading(a)))[0] ?? null
}

const PARTS = ['morning', 'day', 'evening', 'night'] as const
const TOGETHER = 5

/** A fresh day for everyone: what is left of today, and from the evening on, tomorrow. */
async function arrange(clock: Clock, random: Random) {
  const everyone = await residents()
  const tomorrow = new Date(Date.parse(`${clock.day}T12:00:00Z`) + 24 * HOUR).toISOString().slice(0, 10)
  for (const day of sinceSix(clock.hour) >= VOTE_HOUR ? [clock.day, tomorrow] : [clock.day]) {
    // Never the part they are in the middle of: they would jump across town.
    const parts = PARTS.filter((part, index) => day !== clock.day || index > PARTS.indexOf(clock.part))
    const known = new Set((await plansOn(day)).filter(({ who }) => who.length === 1).map(({ who }) => who[0]))
    const without = parts.length ? everyone.filter(({ slug }) => !known.has(slug)) : []
    // A few at a time, so one look around town stays short.
    const some = without.slice(0, TOGETHER)
    if (!some.length) continue
    const days = await writeDays({ people: some, parts, time: { ...clock, day, weekday: new Date(`${day}T12:00:00Z`).getUTCDay() }, event: random() < 0.35 }).catch(() => null)
    // Another server may have been at it too. Someone with two plans would jump about.
    const taken = new Set((await plansOn(day)).filter(({ who }) => who.length === 1).map(({ who }) => who[0]))
    const fresh = days?.filter(({ who }) => !taken.has(who[0])) ?? []
    if (fresh.length) await db.townPlan.createMany({ data: fresh.map((item) => ({ ...item, day })) })
  }
}

const partOf = (hour: number): TownTime['part'] => (hour < 6 || hour >= 23 ? 'night' : hour < 12 ? 'morning' : hour < 18 ? 'day' : 'evening')

/** One look around town. Returns how many things happened. `random` is only passed by tests. */
export async function live(now = new Date(), random: Random = Math.random): Promise<number> {
  if (!townLives()) return 0
  const clock = await clockOf(now)
  if (!clock) return 0
  await db.townScene.deleteMany({ where: { ready: false, createdAt: { lt: new Date(now.getTime() - STALE_MS) } } })
  await db.townTwist.deleteMany({ where: { ready: false, createdAt: { lt: new Date(now.getTime() - STALE_MS) } } })
  // By the real clock, because that is what these are stamped with.
  await db.llmCall.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - BOOKS_KEPT_MS) } } })
  await arrange(clock, random)
  let happened = 0
  if (await discover(clock, now)) happened++
  if (await settle(clock, now, random)) happened++
  const everyone = await residents()
  const open = await db.townTwist.findFirst({ where: { day: clock.day, ready: true, decided: null, plotId: { not: null } }, select: { plotId: true } })
  if (await tellNext(clock, now, random, everyone, chapters(clock, now), open?.plotId ?? null)) happened++
  await startPlot(clock, now, random, everyone)

  const done = await db.townScene.findMany({ where: { day: clock.day }, select: { hour: true, seat: true } })
  // A chapter counts as the second meeting of its hour.
  const isDone = (hour: number, seat: number) => done.some((scene) => scene.hour === hour && (scene.seat === seat || (seat === 1 && scene.seat > 2)))
  const upTo = sinceSix(clock.hour)
  // The present first. The second meeting of an hour is in its second half.
  const wanted = [{ hour: clock.hour, seat: 0 }, ...(clock.minute >= 30 ? [{ hour: clock.hour, seat: 1 }] : [])]
  for (let back = 1; back <= Math.min(CATCH_UP, upTo); back++) wanted.push({ hour: (clock.hour + 24 - back) % 24, seat: 0 })
  // Oldest first, so that what comes later knows about it.
  const missing = wanted.filter(({ hour, seat }) => !isDone(hour, seat)).slice(0, PER_LOOK).sort((a, b) => sinceSix(a.hour) - sinceSix(b.hour) || a.seat - b.seat)
  for (const { hour, seat } of missing) if (await meet({ ...clock, hour, part: partOf(hour) }, seat, now, random)) happened++

  if (await challenge(clock, now, random, everyone)) happened++
  happened += await gossip(clock, now, random, everyone)
  // Last, because a whole mystery takes a while, and it only has to be done once a week.
  await openCase(weekOf(clock.day), now, random)
  return happened
}

async function residents(): Promise<Person[]> {
  return db.spirit.findMany({ where: { origin: 'TOWN', active: true }, orderBy: { slug: 'asc' }, select: { slug: true, name: true, age: true, gender: true, tagline: true, systemPrompt: true, district: true, routine: true } })
}

const pairOf = (one: string, other: string) => (one < other ? { a: one, b: other } : { a: other, b: one })

/** Two people who are in the same place, and have not been the talk of the town all day. */
async function meet(time: TownTime, seat: number, now: Date, random: Random): Promise<boolean> {
  const [everyone, plans, recent] = await Promise.all([residents(), plansOn(time.day), db.townScene.findMany({ where: { ready: true }, orderBy: { createdAt: 'desc' }, take: 16 })])
  const busy = (slug: string) => recent.slice(0, 8).filter(({ who }) => who.includes(slug)).length
  const met = (one: string, other: string) => recent.some(({ who }) => who.includes(one) && who.includes(other))
  // They agreed to be here, so that is where something happens. Once: after that they have talked.
  const hasTalked = (one: string, other: string) => recent.some(({ day, hour, who }) => day === time.day && partOf(hour) === time.part && who.includes(one) && who.includes(other))
  const together = (one: string, other: string) => !hasTalked(one, other) && plans.some(({ day, part, who }) => day === time.day && part === time.part && who.length > 1 && who.includes(one) && who.includes(other))
  const out = everyone.flatMap((person) => {
    const doing = whereIs(person, time, plans)
    return doing ? [{ person, ...doing }] : []
  })
  const [pair] = out
    .flatMap((one, index) => out.slice(index + 1).filter((other) => other.place === one.place).map((other) => ({ one, other })))
    .map(({ one, other }) => ({ one, other, score: random() * 2 - busy(one.person.slug) * 0.5 - busy(other.person.slug) * 0.5 - (met(one.person.slug, other.person.slug) ? 4 : 0) + (together(one.person.slug, other.person.slug) ? 10 : 0) }))
    .sort((a, b) => b.score - a.score)
  if (!pair) return false
  const cast: Present[] = [pair.one, pair.other]
  const [tie, ended] = await Promise.all([db.townTie.findUnique({ where: { a_b: pairOf(pair.one.person.slug, pair.other.person.slug) } }), db.townPlot.findMany({ where: { endedAt: { not: null } }, orderBy: { endedAt: 'asc' }, select: { kind: true, who: true, decided: true } })])
  const taken = couplesFrom(ended).flatMap(({ who }) => who)
  const meeting = pickMeeting({ warmth: tie?.warmth ?? null, lately: recent.slice(0, 7).map(({ kind }) => kind), canDate: canDate(pair.one.person, pair.other.person) && !cast.some(({ person }) => taken.includes(person.slug)), random })
  return (await play(cast, pair.one.place, time, seat, now, turnOf(meeting, random))) !== null
}

/** The week's case begins with somebody finding out, where anyone can overhear it. From there everybody posts about it. */
async function discover(clock: Clock, now: Date): Promise<boolean> {
  const engaged = (await plansOn(clock.day)).filter(({ part, who }) => part === clock.part && who.length > 1).flatMap(({ who }) => who)
  const found = await caseToFind(clock.day, engaged)
  const sceneId = found && (await chapters(clock, now)({ ...found, romance: false, kind: 'case' }))
  if (!sceneId) return false
  await db.$transaction([
    db.townCase.update({ where: { week: found.week }, data: { sceneId } }),
    // They really are there now, so the map has to say so.
    db.townPlan.create({ data: { day: clock.day, part: clock.part, place: found.place, who: found.who, what: 'looking for something that is gone' } }),
  ])
  return true
}

const TWIST_ODDS = 0.35
const turnOf = ({ kind, how, ends, romance }: Meeting, random: Random): Turn => {
  const twist = random() < TWIST_ODDS ? ` But ${TWISTS[Math.floor(random() * TWISTS.length)]}.` : ''
  return { kind, romance: romance === true, text: `${how}.${twist} In the end ${ends}.` }
}

/** What happens this time. */
type Turn = { kind: string; text: string; romance: boolean; plotId?: string }

/** Lets a storyline play its chapters like any other meeting, from seat 3 up. */
const chapters =
  (time: TownTime, now: Date): Play =>
  async ({ who, place, turn, romance, kind, plotId }) => {
    const [everyone, plans, taken] = await Promise.all([residents(), plansOn(time.day), db.townScene.findMany({ where: { day: time.day, hour: time.hour, seat: { gt: 2 } }, select: { seat: true } })])
    const cast = who.flatMap((slug) => {
      const person = everyone.find((one) => one.slug === slug)
      return person ? [{ person, doing: whereIs(person, time, plans)?.doing ?? 'here' }] : []
    })
    return cast.length === who.length ? play(cast, place, time, Math.max(2, ...taken.map(({ seat }) => seat)) + 1, now, { kind, text: turn, romance, plotId }) : null
  }

/** Writes one meeting and lets it change things. Null when nobody would write it. */
async function play(cast: Present[], place: PlaceId, time: TownTime, seat: number, now: Date, turn: Turn): Promise<string | null> {
  const slugs = cast.map(({ person }) => person.slug)
  let id: string
  try {
    // Whoever writes this row first writes the scene, however many servers are looking.
    ;({ id } = await db.townScene.create({ data: { day: time.day, hour: time.hour, seat, place, who: slugs, kind: turn.kind, plotId: turn.plotId, createdAt: now }, select: { id: true } }))
  } catch (error) {
    if (isUniqueViolation(error)) return null
    throw error
  }
  try {
    const key = pairOf(slugs[0], slugs[1])
    const [others, tie, ...pasts] = await Promise.all([
      db.townScene.findMany({ where: { ready: true }, orderBy: { createdAt: 'desc' }, take: 14, select: { who: true, happened: true } }),
      db.townTie.findUnique({ where: { a_b: key } }),
      ...slugs.map((slug) => db.townScene.findMany({ where: { ready: true, who: { has: slug } }, orderBy: { createdAt: 'desc' }, take: 4, select: { happened: true } })),
    ])
    const elsewhere = others.filter(({ who }) => !who.some((slug) => slugs.includes(slug))).map(({ happened }) => happened)
    const isGossip = turn.kind === 'gossip'
    const scene = await thinkingAbout(`scene:${id}`, () => writeScene({ cast, place, time, tie, pasts: pasts.map((past) => past.map(({ happened }) => happened)), turn: turn.text, romance: turn.romance, talk: isGossip ? elsewhere.slice(0, 4) : [], lately: isGossip ? [] : elsewhere.slice(0, 6) }))
    if (!scene) throw new Error('nobody wrote it')
    const warmth = Math.max(-10, Math.min(10, (tie?.warmth ?? 2) + scene.feeling))
    // A story decides for itself when its people meet again.
    const plan = !turn.plotId && scene.plan && (await isFree(scene.plan, slugs, time)) ? scene.plan : null
    await db.$transaction([
      db.townScene.update({ where: { id }, data: { ready: true, lines: scene.lines as Prisma.InputJsonValue, happened: scene.happened } }),
      db.townTie.upsert({ where: { a_b: key }, create: { ...key, warmth, note: scene.tie }, update: { warmth, note: scene.tie } }),
      ...(plan ? [db.townPlan.create({ data: { ...plan, who: slugs } })] : []),
    ])
    return id
  } catch (error) {
    console.warn('[town]', slugs.join('+'), error instanceof Error ? error.message : error)
    await db.townScene.deleteMany({ where: { id, ready: false } })
    return null
  }
}

/** Nobody is in two places, and a day keeps room for ordinary life. */
async function isFree(plan: { day: string; part: string }, slugs: string[], time: TownTime) {
  const order = ['morning', 'day', 'evening', 'night']
  if (plan.day < time.day || (plan.day === time.day && order.indexOf(plan.part) <= order.indexOf(time.part))) return false
  const that = (await plansOn(plan.day)).filter(({ who }) => who.length > 1)
  return that.length < 4 && !that.some((other) => other.part === plan.part && other.who.some((slug) => slugs.includes(slug)))
}

/** The Conductor's challenge of the day. A story at its turning point always goes first: that is what everybody wants a say in. */
async function challenge(clock: Clock, now: Date, random: Random, everyone: Person[]): Promise<boolean> {
  if (await db.townTwist.findUnique({ where: { day: clock.day }, select: { day: true } })) return false
  const { day } = clock
  try {
    await db.townTwist.create({ data: { day, choices: [], about: [], createdAt: now } })
  } catch (error) {
    if (isUniqueViolation(error)) return false
    throw error
  }
  try {
    const twist = (await turningPoint(day)) ?? (await freshTwist(day, random, everyone))
    if (!twist) throw new Error('nobody wrote the challenge')
    const row = await db.townTwist.update({ where: { day }, data: { ...twist, ready: true } })
    await announce(row, clock, now, random, everyone)
    return true
  } catch (error) {
    console.warn('[town] challenge', error instanceof Error ? error.message : error)
    await db.townTwist.deleteMany({ where: { day, ready: false } })
    return false
  }
}

async function turningPoint(day: string) {
  const fork = await forkFor(day)
  return fork && { kind: 'story', title: fork.title, brief: `“${fork.title}” ends tonight, and you decide how. ${fork.question}`, question: fork.question, choices: fork.choices, about: fork.who.slice(0, 2), plotId: fork.id }
}

async function freshTwist(day: string, random: Random, everyone: Person[]) {
  const [ties, plots, earlier] = await Promise.all([db.townTie.findMany(), db.townPlot.findMany({ where: { endedAt: null }, select: { who: true } }), db.townTwist.findMany({ where: { ready: true }, orderBy: { day: 'desc' }, take: 10 })])
  const cast = castTwist({ people: everyone, ties, busy: plots.flatMap(({ who }) => who), lately: earlier, random })
  if (!cast) return null
  const { twist, about } = cast
  const [one, other] = about.map((slug) => everyone.find((person) => person.slug === slug)!)
  const [tie, scenes] = await Promise.all([db.townTie.findUnique({ where: { a_b: pairOf(one.slug, other.slug) } }), db.townScene.findMany({ where: { ready: true, who: { hasSome: about } }, orderBy: { createdAt: 'desc' }, take: 5, select: { happened: true } })])
  const written = await thinkingAbout(`twist:${day}`, () => writeTwist({ twist, about: [one, other], tie: tie?.note ?? null, happened: scenes.map(({ happened }) => happened), titles: earlier.map(({ title }) => title) }))
  return written && { kind: twist.kind, about, ...written }
}

/** Counts the votes, and has it happen. */
async function settle(clock: Clock, now: Date, random: Random): Promise<boolean> {
  const twist = await db.townTwist.findFirst({ where: { ready: true, decided: null, question: { not: '' } }, orderBy: { day: 'desc' }, include: { votes: { select: { choice: true } } } })
  if (!twist || (twist.day === clock.day && (sinceSix(clock.hour) < VOTE_HOUR || now.getTime() - twist.createdAt.getTime() < VOTE_MS))) return false
  const everyone = await residents()
  const plans = await plansOn(clock.day)
  const [one, other] = twist.about.map((slug) => everyone.find((person) => person.slug === slug))
  if (!one || !other) return false
  const { day } = twist
  const lead = twist.votes.reduce((sum, { choice }) => sum + (choice === 0 ? 1 : -1), 0)
  const decided = lead > 0 ? 0 : lead < 0 ? 1 : random() < 0.5 ? 0 : 1
  const tell = (sceneId: string) => announceResult({ day, choice: twist.choices[decided], about: [one.name, other.name], sceneId }, clock, now)
  if (twist.plotId) {
    const sceneId = await conclude(twist.plotId, decided, clock, now, random, everyone, chapters(clock, now))
    if (sceneId) {
      await db.townTwist.update({ where: { day }, data: { decided, sceneId } })
      await tell(sceneId)
      return true
    }
    // Nobody could write it just now. It is tried again, unless the story ended some other way.
    if (await db.townPlot.findFirst({ where: { id: twist.plotId, endedAt: null }, select: { id: true } })) return false
  }
  const here = whereIs(one, clock, plans)
  if (!here) return false
  const theirs = whereIs(other, clock, plans)
  const turn = `The Conductor, whom nobody has ever seen and everybody obeys, set these two a challenge this morning: "${twist.brief}" The whole town voted. ${twist.question} The answer is: "${twist.choices[decided]}". This scene is the challenge itself, done right now, in front of people, from the start to the end. They do it, and it goes that way, with one surprise nobody voted for. One of them wins something or loses something by it. Do not reopen the vote.`
  const sceneId = await play([{ person: one, doing: here.doing }, { person: other, doing: theirs?.place === here.place ? theirs.doing : 'just come in' }], here.place, clock, 2, now, { kind: 'challenge', text: turn, romance: false })
  if (!sceneId) return false
  await db.$transaction([
    db.townTwist.update({ where: { day }, data: { decided, sceneId } }),
    // They really are in the same place now, so the map has to say so.
    db.townPlan.create({ data: { day: clock.day, part: clock.part, place: here.place, who: [one.slug, other.slug], what: 'doing what the Conductor told them to' } }),
  ])
  await tell(sceneId)
  return true
}

const LOOK_EVERY_MS = 5 * 60_000
const running = globalThis as unknown as { townLife?: NodeJS.Timeout; townBusy?: boolean }

async function look() {
  if (running.townBusy) return
  running.townBusy = true
  try {
    await live()
  } catch (error) {
    console.warn('[town]', error instanceof Error ? error.message : error)
  } finally {
    running.townBusy = false
  }
}

/** Started once per server, from instrumentation.ts. */
export function startTown() {
  clearInterval(running.townLife)
  running.townLife = setInterval(look, LOOK_EVERY_MS)
  running.townLife.unref()
}

/** Somebody came back to a town that had stopped. Does not wait for it. */
export const wakeTown = () => void look()
