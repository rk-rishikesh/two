import 'server-only'
import { db } from '@/lib/db'
import type { Prisma, TownPlot, TownScene } from '@/lib/generated/prisma/client'
import { castPlot, couplesFrom, SHAPES, type Couple, type PlotKind } from '@/lib/life/plots'
import { writePlot, type PlotEnding, type PlotStep } from '@/lib/life/plot-writer'
import { plansOn } from '@/lib/life/plans'
import { ticketHolder } from '@/lib/life/posts'
import type { Person } from '@/lib/life/writer'
import { PLACES, sinceSix, type Part, type PlaceId, type TownTime } from '@/lib/town'
import type { PlotDto, SceneLine, TownSceneDto } from '@/lib/types'

/**
 * The stories that run through town for a few days at a time. Each has three chapters, a turning
 * point the whole town votes on, and an ending that stays true: a couple stays a couple.
 * Chapters are plans like any other, so people can see where one is about to happen and turn up.
 */
export const RUNNING = 3
const PARTS: readonly Part[] = ['morning', 'day', 'evening', 'night']
const STALE_MS = 5 * 60_000
/** Planning a whole story takes the free models a while. */
const PLANNING_MS = 15 * 60_000
/** Stories people have finished with stay readable for this long. */
const SHOWN_DAYS = 4
type Random = () => number
type When = { day: string; part: Part }

export const stepsOf = (plot: Pick<TownPlot, 'chapters'>) => plot.chapters as unknown as PlotStep[]
export const endingsOf = (plot: Pick<TownPlot, 'endings'>) => plot.endings as unknown as PlotEnding[]
export const isAtFork = (plot: Pick<TownPlot, 'step' | 'chapters'>) => plot.step >= stepsOf(plot).length
const dayAfter = (day: string, days = 1) => new Date(Date.parse(`${day}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
const following = ({ day, part }: When): When => (part === 'night' ? { day: dayAfter(day), part: 'morning' } : { day, part: PARTS[PARTS.indexOf(part) + 1] })
const isBefore = (one: When, other: When) => one.day < other.day || (one.day === other.day && PARTS.indexOf(one.part) < PARTS.indexOf(other.part))

/** The step that comes next. At the turning point that is the first ending, for everything that is not decided yet. */
const upNext = (plot: TownPlot): PlotStep => stepsOf(plot)[plot.step] ?? endingsOf(plot)[plot.decided ?? 0]

export const activePlots = () => db.townPlot.findMany({ where: { ready: true, endedAt: null }, orderBy: { createdAt: 'asc' } })
const endedPlots = () => db.townPlot.findMany({ where: { endedAt: { not: null }, decided: { not: null } }, orderBy: { endedAt: 'asc' } })

/** Puts the next chapter in everybody's diary, at the first moment from `from` when all of them are free. */
async function schedule(plot: TownPlot, from: When): Promise<void> {
  const step = upNext(plot)
  let when = from
  for (let tries = 0; tries < 10; tries++, when = following(when)) {
    if (isAtFork(plot) && when.part !== 'evening') continue
    const plans = (await plansOn(when.day)).filter(({ part, who }) => part === when.part && who.length > 1)
    if (!plans.some(({ who }) => who.some((slug) => step.who.includes(slug)))) break
  }
  await db.townPlot.update({ where: { id: plot.id }, data: { nextDay: when.day, nextPart: when.part, claimedAt: null } })
  await book(plot, step, when)
}

/** The same row moves with the story, so whoever said they would come is still expected. */
async function book(plot: TownPlot, step: PlotStep, { day, part }: When) {
  const spot = { day, part, place: step.place, who: step.who }
  const known = await db.townPlan.findFirst({ where: { plotId: plot.id }, select: { id: true } })
  if (!known) return void (await db.townPlan.create({ data: { ...spot, what: step.what, plotId: plot.id } }))
  await db.$transaction([db.townPlan.update({ where: { id: known.id }, data: { ...spot, what: step.what } }), db.townTable.updateMany({ where: { planId: known.id, joinedAt: null }, data: spot })])
}

/** Everybody goes to a wedding. */
async function invite(plot: TownPlot, step: PlotStep, time: TownTime, everyone: Person[]) {
  if (plot.kind !== 'wedding') return
  const engaged = new Set((await plansOn(time.day)).filter(({ part, who }) => part === time.part && who.length > 1).flatMap(({ who }) => who))
  const guests = everyone.filter((person) => !step.who.includes(person.slug) && !engaged.has(person.slug))
  const names = plot.who.slice(0, 2).map((slug) => everyone.find((person) => person.slug === slug)?.name).join(' and ')
  await db.townPlan.createMany({ data: guests.map(({ slug }) => ({ day: time.day, part: time.part, place: step.place, who: [slug], what: `at the wedding of ${names}` })) })
}

export type Play = (options: { who: string[]; place: PlaceId; turn: string; romance: boolean; kind: string; plotId?: string }) => Promise<string | null>

/** Plays the next chapter, or the ending. Whatever is scheduled is where the map already has them. */
async function tell(plot: TownPlot, clock: TownTime, now: Date, random: Random, everyone: Person[], play: Play, choice?: 0 | 1): Promise<string | null> {
  const isEnd = isAtFork(plot)
  const decided = isEnd ? (choice ?? (random() < SHAPES[plot.kind as PlotKind].odds ? 0 : 1)) : null
  const step = decided === null ? stepsOf(plot)[plot.step] : endingsOf(plot)[decided]
  // Whoever claims it writes it, however many servers are looking.
  const { count } = await db.townPlot.updateMany({ where: { id: plot.id, step: plot.step, endedAt: null, OR: [{ claimedAt: null }, { claimedAt: { lt: new Date(now.getTime() - STALE_MS) } }] }, data: { claimedAt: now } })
  if (!count) return null
  // The map and the diary say what is really happening, which way it went included.
  await book(plot, step, clock)
  if (isEnd) await invite(plot, step, clock, everyone)
  const before = await db.townScene.findMany({ where: { plotId: plot.id, ready: true }, orderBy: { createdAt: 'asc' }, select: { happened: true } })
  const after = isEnd ? undefined : stepsOf(plot)[plot.step + 1]
  const turn = [
    `This is ${isEnd ? 'the last chapter' : `chapter ${plot.step + 1}`} of a story called "${plot.title}". ${plot.premise}`,
    before.length ? `So far:\n${before.map(({ happened }) => `- ${happened}`).join('\n')}` : '',
    decided !== null && plot.question ? `${plot.question} The choice has been made: "${plot.choices[decided]}". Do not reopen it.` : '',
    `Now this happens, all of it, in this scene: ${step.beat}${decided === null ? ' Stop where it has got worse or stranger, with nothing solved.' : ` It ends like this: ${endingsOf(plot)[decided].outcome}`}`,
    after ? `Later on they are ${after.what}, at ${PLACES[after.place].name}, so do not rule that out.` : '',
  ].filter(Boolean).join('\n')
  const sceneId = await play({ who: step.who, place: step.place, turn, romance: SHAPES[plot.kind as PlotKind].romance === true, kind: `plot:${plot.kind}`, plotId: plot.id }).catch(() => null)
  if (!sceneId) {
    await db.townPlot.update({ where: { id: plot.id }, data: { claimedAt: null } })
    return null
  }
  const told = await db.townPlot.update({ where: { id: plot.id }, data: isEnd ? { decided, endedAt: now, nextDay: null, nextPart: null, claimedAt: null } : { step: { increment: 1 } } })
  await db.townPlan.updateMany({ where: { plotId: plot.id }, data: { plotId: null } })
  if (isEnd) return sceneId
  // The turning point waits for tomorrow's challenge, so that people get to vote on it.
  const soon = following(clock)
  await schedule(told, isAtFork(told) ? { day: dayAfter(clock.day), part: 'evening' } : random() < 0.4 ? following(soon) : soon)
  return sceneId
}

/** One chapter an hour at most, so they are spread over the day: the one that has waited longest. `voting`: that one ends when the votes are counted. */
export async function tellNext(clock: TownTime, now: Date, random: Random, everyone: Person[], play: Play, voting: string | null): Promise<boolean> {
  if (await db.townScene.findFirst({ where: { day: clock.day, hour: clock.hour, plotId: { not: null } }, select: { id: true } })) return false
  const due = (await activePlots()).filter((plot) => plot.id !== voting && plot.nextDay && !isBefore(clock, { day: plot.nextDay, part: plot.nextPart as Part })).sort((a, b) => a.nextDay!.localeCompare(b.nextDay!) || PARTS.indexOf(a.nextPart as Part) - PARTS.indexOf(b.nextPart as Part))
  const plans = (await plansOn(clock.day)).filter(({ part, who }) => part === clock.part && who.length > 1)
  for (const plot of due) {
    const { who } = upNext(plot)
    // The server was off, and by now some of them are busy.
    const isBusy = plans.some((plan) => plan.plotId !== plot.id && plan.who.some((slug) => who.includes(slug)))
    // Endings are for the evening, even when the server was off at the right time.
    const isWrongTime = isAtFork(plot) && clock.part !== 'evening'
    if (isBusy || isWrongTime) {
      await schedule(plot, following(clock))
      continue
    }
    return (await tell(plot, clock, now, random, everyone, play)) !== null
  }
  return false
}

/** The town has voted. */
export async function conclude(plotId: string, choice: 0 | 1, clock: TownTime, now: Date, random: Random, everyone: Person[], play: Play): Promise<string | null> {
  const plot = await db.townPlot.findUnique({ where: { id: plotId } })
  return plot && !plot.endedAt && isAtFork(plot) ? tell(plot, clock, now, random, everyone, play, choice) : null
}

/** What the Conductor should ask today: a story that has got to its turning point. */
export async function forkFor(day: string): Promise<TownPlot | null> {
  const plots = (await activePlots()).filter((plot) => isAtFork(plot) && plot.nextDay === day)
  return plots.sort((a, b) => SHAPES[b.kind as PlotKind].weight - SHAPES[a.kind as PlotKind].weight)[0] ?? null
}

const factsOf = (plots: TownPlot[], slug: string) => plots.flatMap((plot) => endingsOf(plot)[plot.decided!].facts.filter(({ who }) => who === slug).map(({ fact }) => fact))

/** Starts one, if there is room for it. */
export async function startPlot(clock: TownTime, now: Date, random: Random, everyone: Person[]): Promise<boolean> {
  await db.townPlot.deleteMany({ where: { ready: false, createdAt: { lt: new Date(now.getTime() - PLANNING_MS) } } })
  const [all, ended] = await Promise.all([db.townPlot.findMany({ where: { endedAt: null } }), endedPlots()])
  if (all.length >= RUNNING) return false
  const couples = couplesFrom(ended)
  const since = ({ who }: Couple) => ended.length - 1 - ended.findLastIndex((plot) => who.every((slug) => plot.who.includes(slug)))
  const cast = castPlot({ people: everyone, busy: all.flatMap((plot) => plot.who), recent: ended.slice(-14).reverse().flatMap((plot) => plot.who), couples, ended: since, active: [...all, ...ended.slice(-2)].map(({ kind }) => kind), first: await ticketHolder(now), random })
  if (!cast) return false

  const { kind, leads, extras } = cast
  const people = [...leads, ...extras].map((slug) => everyone.find((person) => person.slug === slug)!)
  const { id } = await db.townPlot.create({ data: { kind, who: leads, choices: [], createdAt: now }, select: { id: true } })
  try {
    const [ties, scenes] = await Promise.all([
      db.townTie.findMany({ where: { OR: [{ a: { in: leads } }, { b: { in: leads } }] }, orderBy: { updatedAt: 'desc' }, take: 6 }),
      db.townScene.findMany({ where: { ready: true, who: { hasSome: leads } }, orderBy: { createdAt: 'desc' }, take: 6, select: { happened: true } }),
    ])
    const written = await writePlot({
      kind,
      leads: [people[0], people[1]],
      extras: people.slice(2),
      ties: ties.map(({ note }) => note),
      happened: scenes.map(({ happened }) => happened),
      titles: [...ended.slice(-10), ...all].filter(({ title }) => title).map(({ title, premise }) => `${title}: ${premise}`),
      past: leads.flatMap((slug) => factsOf(ended, slug).slice(-3).map((fact) => `${everyone.find((person) => person.slug === slug)?.name} ${fact}.`)),
    })
    if (!written) throw new Error('nobody wrote it')
    const { chapters, endings, ...rest } = written
    const plot = await db.townPlot.update({ where: { id }, data: { ...rest, chapters: chapters as unknown as Prisma.InputJsonValue, endings: endings as unknown as Prisma.InputJsonValue, ready: true } })
    // A town with nothing going on should not have to wait for this afternoon.
    await schedule(plot, all.some(({ ready }) => ready) ? following(clock) : clock)
    return true
  } catch (error) {
    console.warn('[town] story', kind, leads.join('+'), error instanceof Error ? error.message : error)
    await db.townPlot.deleteMany({ where: { id, ready: false } })
    return false
  }
}

const hasCome = (scene: { day: string; hour: number }, time: TownTime) => scene.day < time.day || (scene.day === time.day && sinceSix(scene.hour) <= sinceSix(time.hour))
export const toScene = ({ id, day, hour, place, who, lines, happened, plotId }: TownScene): TownSceneDto => ({ id, day, hour, place: place as PlaceId, who, lines: lines as SceneLine[], happened, plot: plotId })

/** As far as one person's clock has got. A story nobody has seen the start of is not there yet. */
export async function plotsFor(time: TownTime, voting: string | null): Promise<{ plots: PlotDto[]; couples: Couple[]; /** Ended ones, oldest first. */ over: TownPlot[] }> {
  const [rows, plans] = await Promise.all([db.townPlot.findMany({ where: { ready: true }, orderBy: { createdAt: 'desc' } }), db.townPlan.findMany({ where: { plotId: { not: null }, day: { gte: time.day } } })])
  const recent = rows.filter((plot) => !plot.endedAt || plot.createdAt.getTime() > Date.parse(`${dayAfter(time.day, -SHOWN_DAYS - 3)}T00:00:00Z`))
  const scenes = (await db.townScene.findMany({ where: { ready: true, plotId: { in: recent.map(({ id }) => id) } }, orderBy: { createdAt: 'asc' } })).filter((scene) => hasCome(scene, time))
  const isOver = (plot: TownPlot) => {
    if (!plot.endedAt) return false
    const mine = scenes.filter(({ plotId }) => plotId === plot.id)
    return !recent.includes(plot) || mine.length > stepsOf(plot).length
  }
  const plots = recent.flatMap((plot): PlotDto[] => {
    const chapters = scenes.filter(({ plotId }) => plotId === plot.id)
    if (!chapters.length) return []
    const over = isOver(plot)
    if (over && chapters.at(-1)!.day < dayAfter(time.day, -SHOWN_DAYS)) return []
    const plan = plans.find((one) => one.plotId === plot.id)
    const isAhead = plan && !isBefore({ day: plan.day, part: plan.part as Part }, time)
    return [
      {
        id: plot.id,
        kind: plot.kind,
        title: plot.title,
        premise: plot.premise,
        who: plot.who,
        chapters: chapters.map(toScene),
        next: !over && isAhead ? { plan: plan.id, day: plan.day, part: plan.part as Part, place: plan.place as PlaceId } : null,
        voting: !over && plot.id === voting,
        outcome: over ? endingsOf(plot)[plot.decided!].outcome : null,
      },
    ]
  })
  const over = rows.filter(isOver).reverse().sort((a, b) => a.endedAt!.getTime() - b.endedAt!.getTime())
  return { plots, couples: couplesFrom(over), over }
}

/** What someone knows of their own story, for a chat: what is going on, and what earlier ones left behind. */
export async function plotsOf(slug: string, time: TownTime): Promise<string[]> {
  const { plots, couples, over } = await plotsFor(time, null)
  const mine = plots.filter(({ who, outcome }) => outcome === null && who.includes(slug))
  const facts = factsOf(over, slug).slice(-5)
  const partner = couples.find(({ who }) => who.includes(slug))
  const names = new Map((await db.spirit.findMany({ where: { origin: 'TOWN' }, select: { slug: true, name: true } })).map((person) => [person.slug, person.name]))
  const elsewhere = plots.filter(({ who, outcome }) => outcome !== null && !who.includes(slug)).slice(0, 2)
  return [
    ...mine.map(({ premise, chapters, voting }) => `YOU ARE IN THE MIDDLE OF THIS, and it is on your mind: ${premise} So far: ${chapters.map(({ happened }) => happened).join(' ')} You do not know how it will end, and you want to know what they would do.${voting ? ' The whole town is voting on it today, which you have feelings about.' : ''}`),
    ...(partner ? [`YOU ARE ${partner.state === 'married' ? 'MARRIED TO' : 'TOGETHER WITH'} ${names.get(partner.who.find((other) => other !== slug)!) ?? 'someone in town'}.`] : []),
    ...(facts.length ? [`WHAT HAS CHANGED IN YOUR LIFE. All of it is true, and about you:\n${facts.map((fact) => `- ${names.get(slug)} ${fact}`).join('\n')}`] : []),
    ...(elsewhere.length ? [`THE TALK OF THE TOWN: ${elsewhere.map(({ outcome }) => outcome).join(' ')}`] : []),
  ]
}
