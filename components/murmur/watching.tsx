'use client'

import { Heart, Ticket } from 'lucide-react'
import Image from 'next/image'
import type { ReactNode } from 'react'
import { useCast } from '@/components/murmur/faces'
import { useOverlays } from '@/components/overlays'
import { Going, LATER, PARTS } from '@/components/town/going'
import { KINDS } from '@/components/town/plot'
import { Avatar, isPrivate } from '@/components/ui/avatar'
import { ApiFailure } from '@/lib/client/api'
import { useTown, type useFeed } from '@/lib/client/data'
import { useSeenStories } from '@/lib/client/stores'
import { useNow } from '@/lib/client/time'
import { listOf } from '@/lib/list-of'
import { PLACES, townTime } from '@/lib/town'

/** Who is loved, what is going on with whom, and where to be tonight. */
export function Watching({ feed }: { feed: ReturnType<typeof useFeed> }) {
  const { plans, tables, plots, promise } = useTown()
  const { open, toast } = useOverlays()
  const heard = useSeenStories()
  const cast = useCast()
  const time = townTime(new Date(useNow()))
  const ranked = feed.loved.flatMap(({ slug, hearts }) => cast([slug]).map((spirit) => ({ spirit, hearts })))
  const [first, ...rest] = ranked
  const stories = plots.toSorted((a, b) => Number(b.voting) - Number(a.voting) || Number(a.outcome !== null) - Number(b.outcome !== null))
  const later = plans.filter(({ day, part, who }) => who.length > 1 && day === time.day && PARTS.indexOf(part) >= PARTS.indexOf(time.part)).toSorted((a, b) => PARTS.indexOf(a.part) - PARTS.indexOf(b.part))
  return (
    <div className="flex flex-col gap-9">
      {first && (
        <Section title="Most loved this week" note="Whoever has the most hearts on Sunday night wins the golden ticket: the next big story is about them.">
          <button type="button" onClick={() => open({ kind: 'dossier', slug: first.spirit.slug })} className="group relative mt-3 block aspect-[16/10] w-full overflow-hidden rounded-2xl text-left">
            <Image src={first.spirit.teaserUrl} unoptimized={isPrivate(first.spirit.teaserUrl)} alt="" fill sizes="26rem" className="object-cover object-[50%_22%] transition-transform duration-500 group-hover:scale-105" />
            <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 to-transparent to-60%" />
            <span className="absolute inset-x-4 bottom-3 flex items-end justify-between gap-3">
              <span className="text-2xl leading-tight font-extrabold">{first.spirit.name}</span>
              <Hearts count={first.hearts} />
            </span>
            <Ticket aria-hidden className="absolute top-3 right-3 size-7 -rotate-12 text-lit drop-shadow-[0_2px_6px_black]" />
          </button>
          <ol start={2} className="mt-2">
            {rest.slice(0, 4).map(({ spirit, hearts }, index) => (
              <li key={spirit.slug}>
                <button type="button" onClick={() => open({ kind: 'dossier', slug: spirit.slug })} className="flex min-h-12 w-full items-center gap-3 text-left hover:text-lit">
                  <span className="w-4 text-center font-bold text-muted tabular-nums">{index + 2}</span>
                  <Avatar spirit={spirit} size={34} />
                  <span className="min-w-0 flex-1 truncate font-semibold">{spirit.name}</span>
                  <Hearts count={hearts} />
                </button>
              </li>
            ))}
          </ol>
        </Section>
      )}
      {stories.length > 0 && (
        <Section title="Going on for days">
          <ul className="mt-2 flex flex-col">
            {stories.map((plot) => {
              const fresh = plot.chapters.some(({ id }) => !heard.includes(id))
              return (
                <li key={plot.id}>
                  <button type="button" onClick={() => open({ kind: 'plot', id: plot.id })} className="group flex w-full items-center gap-3.5 py-2.5 text-left">
                    <span className="flex shrink-0 -space-x-3">{cast(plot.who.slice(0, 2)).map((spirit) => <Avatar key={spirit.slug} spirit={spirit} size={44} />)}</span>
                    <span className="min-w-0 flex-1 leading-snug">
                      <span className="block font-bold group-hover:underline">{plot.title}</span>
                      <span className="block text-sm text-muted">
                        {KINDS[plot.kind] ?? 'Story'} · {plot.voting ? <span className="font-semibold text-lit">You decide the end today</span> : plot.outcome ? 'It is over' : `Part ${plot.chapters.length}`}
                        {fresh && !plot.voting && <span className="ml-1.5 font-semibold text-lit">New</span>}
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </Section>
      )}
      {later.length > 0 && (
        <Section title="Be there">
          <ul className="mt-2 flex flex-col">
            {later.map((plan) => (
              <li key={plan.id} className="flex items-center gap-3 py-2.5 leading-snug">
                <p className="min-w-0 flex-1">
                  <span className="block text-sm text-muted">{plan.part === time.part ? 'Now' : LATER[plan.part]}, {PLACES[plan.place].name}</span>
                  {listOf(cast(plan.who).map(({ name }) => name))}, {plan.what}
                </p>
                <Going
                  when={PARTS.indexOf(plan.part) - PARTS.indexOf(time.part)}
                  table={tables.find((table) => table.plan === plan.id)}
                  onGo={() => open({ kind: 'table', seat: { plan: plan.id } })}
                  onPromise={(going) => promise(plan.id, going).catch((error) => toast(error instanceof ApiFailure ? error.message : 'That didn’t go through. Try again.'))}
                />
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  )
}

const Hearts = ({ count }: { count: number }) => (
  <span className="flex items-center gap-1.5 font-semibold tabular-nums">
    <Heart aria-hidden className="size-4 text-[#ff6b81]" fill="currentColor" /> {count}
  </span>
)

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className="text-xl font-extrabold tracking-tight">{title}</h2>
      {note && <p className="mt-1 text-sm leading-relaxed text-muted">{note}</p>}
      {children}
    </section>
  )
}
