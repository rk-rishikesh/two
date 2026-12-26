'use client'

import { Newspaper } from 'lucide-react'
import { useOverlays } from '@/components/overlays'
import { Avatar } from '@/components/ui/avatar'
import { useSpirits, useTown } from '@/lib/client/data'
import { editionStore, useSeenStories } from '@/lib/client/stores'
import { listOf } from '@/lib/list-of'
import { useNow } from '@/lib/client/time'
import { PLACES, sinceSix, townTime, type Plan } from '@/lib/town'
import type { PlotDto, TownDto, TownSceneDto } from '@/lib/types'

type Printed = TownDto['paper'] | undefined
const issueOf = (paper: Printed) => (!paper ? '' : paper.question.decided === null ? paper.day : `${paper.day}, late edition`)
/** What there is to read: the issue, and the newest chapter of the stories in it. */
export const editionOf = (paper: Printed, plots: PlotDto[]) => {
  const latest = plots.flatMap(({ chapters }) => chapters).reduce<TownSceneDto | null>((last, chapter) => (last && `${last.day}${sinceSix(last.hour) + 10}` >= `${chapter.day}${sinceSix(chapter.hour) + 10}` ? last : chapter), null)
  return `${issueOf(paper)}#${latest?.id ?? ''}`
}

export function PaperButton() {
  const { open } = useOverlays()
  const { town, plots } = useTown()
  const read = editionStore.use()
  if (!town?.paper && !plots.length) return null
  const fresh = read !== editionOf(town?.paper, plots)
  return (
    <button
      type="button"
      onClick={() => open({ kind: 'paper' })}
      aria-label={fresh ? 'Today’s paper, not read yet' : 'Today’s paper'}
      className="glass relative grid size-11 place-items-center rounded-full"
    >
      <Newspaper aria-hidden className="size-5" />
      {fresh && <span aria-hidden className="absolute top-0 right-0 size-3 rounded-full border-2 border-ink bg-lit" />}
    </button>
  )
}

/** Somebody is talking right now, maybe on a part of the map that is not on the screen. */
export function TalkCard({ scene }: { scene: TownSceneDto }) {
  const { open } = useOverlays()
  const spirits = useSpirits()
  const cast = scene.who.flatMap((slug) => spirits.find((spirit) => spirit.slug === slug) ?? [])
  const plot = useTown().plots.find(({ id }) => id === scene.plot)
  return (
    <div data-testid="talk-card" className="mx-3 mb-2 flex items-center gap-3 rounded-2xl border border-line bg-card/95 p-3 backdrop-blur-xl">
      <span className="flex -space-x-3">{cast.map((spirit) => <Avatar key={spirit.slug} spirit={spirit} size={40} />)}</span>
      <p className="min-w-0 flex-1 text-[0.9375rem] leading-snug">
        <span className="font-bold">{listOf(cast.map(({ name }) => name))} are {plot ? 'at it again' : 'talking'}.</span> <span className="text-muted">{plot ? `“${plot.title}”, at` : 'At'} {PLACES[scene.place].name}.</span>
      </p>
      <button type="button" onClick={() => open({ kind: 'scene', id: scene.id })} className="btn btn-plain shrink-0 px-4 whitespace-nowrap">
        Listen in
      </button>
    </div>
  )
}

/** What two people are doing together right now. `expected`: the user said they would come, and has not yet. */
export function usePlansNow() {
  const { plans, tables } = useTown()
  const spirits = useSpirits()
  const time = townTime(new Date(useNow()))
  const on = plans.filter(({ day, part, who }) => day === time.day && part === time.part && who.length > 1 && who.every((slug) => spirits.some((spirit) => spirit.slug === slug)))
  const tableOf = (plan: Plan) => tables.find((table) => table.plan === plan.id)
  return { expected: on.find((plan) => tableOf(plan)?.went === false), other: on.find((plan) => !tableOf(plan)) }
}

/** Two people are doing what they agreed to do. `promised`: and the user said they would come. */
function PlanCard({ plan, promised }: { plan: Plan; promised: boolean }) {
  const { open } = useOverlays()
  const spirits = useSpirits()
  const cast = plan.who.flatMap((slug) => spirits.find((spirit) => spirit.slug === slug) ?? [])
  return (
    <div data-testid="plan-card" className="mx-3 mb-2 flex items-center gap-3 rounded-2xl border border-line bg-card/95 p-3 backdrop-blur-xl">
      <span className="flex -space-x-3">{cast.map((spirit) => <Avatar key={spirit.slug} spirit={spirit} size={40} />)}</span>
      <p className="min-w-0 flex-1 text-[0.9375rem] leading-snug">
        <span className="font-bold">{promised ? `${listOf(cast.map(({ name }) => name))} are expecting you.` : `${listOf(cast.map(({ name }) => name))} are ${plan.what}.`}</span>{' '}
        <span className="text-muted">At {PLACES[plan.place].name}.</span>
      </p>
      <button type="button" onClick={() => open({ kind: 'table', seat: { plan: plan.id } })} className={`btn ${promised ? 'btn-lit' : 'btn-plain'} shrink-0 px-4 whitespace-nowrap`}>
        {promised ? 'Go' : 'Join in'}
      </button>
    </div>
  )
}

/** Somewhere they said they would be comes first. Then the paper, until it has been opened, and whoever is about. */
export function PaperCard({ talking }: { talking?: TownSceneDto }) {
  const { expected, other } = usePlansNow()
  const heard = useSeenStories()
  const { open } = useOverlays()
  const paper = useTown().town?.paper
  const read = editionStore.use()
  if (expected) return <PlanCard plan={expected} promised />
  if (!paper || read.split('#')[0] === issueOf(paper)) {
    if (talking && !heard.includes(talking.id)) return <TalkCard scene={talking} />
    return other ? <PlanCard plan={other} promised={false} /> : null
  }
  const { decided, choices, about } = paper.question
  return (
    <div data-testid="paper-card" className="mx-3 mb-2 flex items-center gap-3 newsprint p-3">
      <Newspaper aria-hidden className="size-6 shrink-0" />
      <p className="min-w-0 flex-1 leading-snug">
        <span className="block text-sm opacity-75">{decided === null ? 'In today’s paper' : 'The town has decided'}</span>
        <span className="line-clamp-2 font-head text-lg leading-tight font-extrabold">{decided === null ? paper.headline : about.length ? choices[decided] : paper.headline}</span>
      </p>
      <button type="button" onClick={() => open({ kind: 'paper' })} className="press press-dark shrink-0">
        Read
      </button>
    </div>
  )
}
