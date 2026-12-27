'use client'

import Link from 'next/link'
import { Conductor } from '@/components/murmur/faces'
import { useOverlays } from '@/components/overlays'
import { Avatar } from '@/components/ui/avatar'
import { useSpirits, useTown } from '@/lib/client/data'
import { twistStore, useSeenStories } from '@/lib/client/stores'
import { listOf } from '@/lib/list-of'
import { useNow } from '@/lib/client/time'
import { PLACES, townTime, type Plan } from '@/lib/town'
import type { TownSceneDto, TwistDto } from '@/lib/types'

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

/** What the challenge has to say for itself: new in the morning, and again once it is decided. */
export const editionOf = ({ day, decided }: TwistDto) => (decided === null ? day : `${day}, decided`)

/** Somewhere they said they would be comes first. Then the Conductor, until they have had their say, and whoever is about. */
export function NowCard({ talking }: { talking?: TownSceneDto }) {
  const { expected, other } = usePlansNow()
  const heard = useSeenStories()
  const twist = useTown().town?.twist
  const seen = twistStore.use()
  if (expected) return <PlanCard plan={expected} promised />
  if (!twist || seen === editionOf(twist) || (twist.decided === null && (twist.mine !== null || !twist.open))) {
    if (talking && !heard.includes(talking.id)) return <TalkCard scene={talking} />
    return other ? <PlanCard plan={other} promised={false} /> : null
  }
  return (
    <div data-testid="twist-card" className="mx-3 mb-2 flex items-center gap-3 rounded-2xl border border-[#e9b44c]/45 bg-[#2a1410]/95 p-3 backdrop-blur-xl">
      <Conductor size={40} />
      <p className="min-w-0 flex-1 text-[0.9375rem] leading-snug">
        <span className="font-bold">{twist.decided === null ? `${twist.title}.` : 'The town has decided.'}</span> <span className="text-muted">{twist.decided === null ? twist.ask : `“${twist.choices[twist.decided]}”`}</span>
      </p>
      <Link href="/murmur" className="btn btn-lit shrink-0 px-4 whitespace-nowrap">
        {twist.decided === null ? 'Vote' : 'See it'}
      </Link>
    </div>
  )
}
