import 'server-only'
import { db } from '@/lib/db'
import type { User } from '@/lib/generated/prisma/client'
import { caseTalk } from '@/lib/cases'
import { growWith } from '@/lib/friends'
import { ApiError } from '@/lib/http'
import { townLives, wakeTown } from '@/lib/life'
import { latestNews, onAir } from '@/lib/life/news'
import { lifeLine } from '@/lib/life/lives'
import { plansOn } from '@/lib/life/plans'
import { plotsFor, plotsOf, toScene } from '@/lib/life/storylines'
import { tablesOn } from '@/lib/tables'
import { sinceSix, townTime, type TownTime } from '@/lib/town'
import type { SceneLine, TownDto } from '@/lib/types'

/** The town as one person sees it, up to their own clock. */
const MINUTE = 60_000
const SHOWN = 24

const dayBefore = (day: string) => new Date(Date.parse(`${day}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
const hasCome = (time: TownTime) => (scene: { day: string; hour: number }) => scene.day < time.day || (scene.day === time.day && sinceSix(scene.hour) <= sinceSix(time.hour))
const newest = (a: { day: string; hour: number; seat: number }, b: { day: string; hour: number; seat: number }) => b.day.localeCompare(a.day) || sinceSix(b.hour) - sinceSix(a.hour) || b.seat - a.seat

async function scenesFor(user: User, time: TownTime, slug?: string) {
  const rows = await db.townScene.findMany({
    where: { ready: true, day: { in: [time.day, dayBefore(time.day)] }, ...(slug && { who: { has: slug } }) },
  })
  return rows.filter(hasCome(time)).sort(newest)
}

export async function getTown(user: User, now = new Date()): Promise<TownDto> {
  const time = townTime(now, user.timezone)
  if (!user.seenAt || now.getTime() - user.seenAt.getTime() > 5 * MINUTE) {
    await db.user.update({ where: { id: user.id }, data: { seenAt: now } })
    wakeTown()
  }
  const [scenes, plans, paper, ties, news, tables] = await Promise.all([
    scenesFor(user, time),
    plansOn(time.day),
    db.townPaper.findFirst({ where: { day: time.day, ready: true }, include: { votes: { select: { userId: true, choice: true } } } }),
    db.townTie.findMany({ orderBy: { updatedAt: 'desc' }, take: 60 }),
    latestNews(time),
    tablesOn(user, time.day, now),
  ])
  const mine = paper?.votes.find(({ userId }) => userId === user.id)?.choice ?? null
  // Someone whose clock is behind hears about it when it is evening there too.
  const outcome = paper?.sceneId ? scenes.find(({ id }) => id === paper.sceneId) : undefined
  const isKnown = Boolean(outcome)
  const { plots, couples } = await plotsFor(time, paper?.plotId && !isKnown ? paper.plotId : null)
  const total = paper?.votes.length ?? 0
  const first = total ? Math.round((paper!.votes.filter(({ choice }) => choice === 0).length / total) * 100) : 0
  return {
    lives: townLives(),
    day: time.day,
    plans: plans.map(({ id, day, part, place, who, what }) => ({ id, day, part, place, who, what })),
    scenes: scenes.slice(0, SHOWN).map(toScene),
    paper: paper && {
      day: paper.day,
      headline: paper.headline,
      lead: paper.lead,
      items: paper.items as NonNullable<TownDto['paper']>['items'],
      question: {
        ask: paper.question,
        choices: paper.choices,
        about: paper.about,
        open: paper.decided === null,
        mine,
        shares: total && (mine !== null || isKnown) ? [first, 100 - first] : null,
        decided: isKnown ? paper.decided : null,
        sceneId: isKnown ? paper.sceneId : null,
        plot: plots.some(({ id }) => id === paper.plotId) ? paper.plotId : null,
      },
    },
    ties: ties.map(({ a, b, warmth, note }) => ({ who: [a, b], warmth, note })),
    tables,
    plots,
    couples,
    news,
  }
}

export async function vote(user: User, choice: number, now = new Date()): Promise<TownDto> {
  const { day } = townTime(now, user.timezone)
  const paper = await db.townPaper.findFirst({ where: { day, ready: true, decided: null }, select: { day: true, about: true } })
  if (!paper) throw new ApiError(409, 'closed', 'That’s been settled already.')
  await db.townVote.upsert({ where: { day_userId: { day, userId: user.id } }, create: { day, userId: user.id, choice }, update: { choice } })
  await growWith(user, paper.about, 'vote', now)
  return getTown(user, now)
}

/** What a resident knows about their own week, for a chat. Only what this person could have heard of too. */
export async function lifeOf(user: User, slug: string, time: TownTime): Promise<string[]> {
  const [scenes, ties, tv, plots, talk] = await Promise.all([
    scenesFor(user, time, slug),
    db.townTie.findMany({ where: { OR: [{ a: slug }, { b: slug }] }, orderBy: { updatedAt: 'desc' }, take: 4 }),
    onAir(slug, time),
    plotsOf(slug, time),
    caseTalk(time.day),
  ])
  const life = lifeLine(slug)
  const always = [...(life ? [`WHAT YOU ARE AFTER. ${life} It is on your mind most days. Talk about it the way people talk about their own lives, and ask them about theirs.`] : []), ...plots, ...talk, ...tv]
  const seen = new Set(scenes.map(({ who }) => [...who].sort().join('+')))
  const known = ties.filter(({ a, b }) => seen.has(`${a}+${b}`))
  if (!scenes.length) return always
  const when = (scene: { day: string; hour: number }) => (scene.day !== time.day ? 'yesterday' : sinceSix(scene.hour) >= sinceSix(time.hour) - 1 ? 'just now' : `today, about ${scene.hour}:00`)
  const [latest] = scenes
  const names = new Map((await db.spirit.findMany({ where: { slug: { in: latest.who } }, select: { slug: true, name: true } })).map(({ slug, name }) => [slug, name]))
  return [
    `WHAT REALLY HAPPENED TO YOU LATELY. It is true and it matters to you. Have feelings about it, take sides, change the subject if it is awkward. Bring up one of these when it fits, a piece at a time, and never list them:\n${scenes.slice(0, 5).map((scene) => `- ${when(scene)}: ${scene.happened}`).join('\n')}`,
    `The last of it, word for word. For when they ask about it, not a way of talking to copy:\n${(latest.lines as SceneLine[]).map((line) => `${line.who === slug ? 'You' : names.get(line.who)}: "${line.text}"`).join('\n')}`,
    ...(known.length ? [`HOW THINGS STAND:\n${known.map(({ note }) => `- ${note}`).join('\n')}`] : []),
    ...always,
  ]
}
