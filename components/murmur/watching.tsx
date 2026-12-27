'use client'

import { Heart, Ticket, X } from 'lucide-react'
import Image from 'next/image'
import type { ReactNode } from 'react'
import { useCast } from '@/components/murmur/faces'
import { Dialog, useOverlays } from '@/components/overlays'
import { Going, LATER, PARTS } from '@/components/town/going'
import { KINDS } from '@/components/town/plot'
import { Avatar, isPrivate } from '@/components/ui/avatar'
import { ApiFailure } from '@/lib/client/api'
import { useFeed, useTown } from '@/lib/client/data'
import { useSeenStories } from '@/lib/client/stores'
import { useNow } from '@/lib/client/time'
import { isSpot, spotOf } from '@/lib/scene'
import { listOf } from '@/lib/list-of'
import { PLACES, townTime } from '@/lib/town'

/** Who is loved, what is going on with whom, and where to be tonight. */
export function Watching({ onClose }: { onClose: () => void }) {
  const feed = useFeed()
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
    <Dialog label="What’s on" onClose={onClose} className="bg-ink/75 backdrop-blur-2xl">
      <div className="scroll-area flex h-full flex-col gap-9 pb-10">
      {first ? (
        <section aria-label="Most loved this week">
          <button type="button" onClick={() => open({ kind: 'dossier', slug: first.spirit.slug })} className="group relative block h-88 w-full overflow-hidden text-left">
            <span className="absolute inset-0 [mask-image:linear-gradient(black_55%,transparent)]">
              <Image src={first.spirit.teaserUrl} unoptimized={isPrivate(first.spirit.teaserUrl)} alt="" fill loading="eager" sizes="(max-width: 1023px) 100vw, 460px" className="object-cover object-[50%_18%] transition-transform duration-500 group-hover:scale-105" />
              <span className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent to-70%" />
            </span>
            <span className="absolute inset-x-5 bottom-2">
              <span className="flex items-center gap-2 font-semibold text-lit"><Ticket aria-hidden className="size-5 -rotate-12" /> Most loved this week</span>
              <span className="mt-1 flex items-end justify-between text-5xl leading-none font-extrabold tracking-tight">{first.spirit.name} <span className="text-xl"><Hearts count={first.hearts} /></span></span>
            </span>
          </button>
          <p className="mt-2 px-5 leading-snug text-white/75">Whoever has the most hearts on Sunday night gets the next big story.</p>
          <ol start={2} className="mt-5 flex justify-between px-5">
            {rest.slice(0, 5).map(({ spirit, hearts }) => (
              <li key={spirit.slug}>
                <button type="button" onClick={() => open({ kind: 'dossier', slug: spirit.slug })} className="flex flex-col items-center gap-1 text-sm transition-transform hover:-translate-y-1">
                  <Avatar spirit={spirit} size={56} />
                  <span className="mt-1 font-semibold">{spirit.name}</span>
                  <Hearts count={hearts} />
                </button>
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <h2 className="pad-top px-5 text-3xl font-extrabold tracking-tight">What’s on</h2>
      )}
      {stories.length > 0 && (
        <Section title="Going on for days">
          <ul className="mt-3 flex flex-col gap-3">
            {stories.map((plot) => {
              const fresh = plot.chapters.some(({ id }) => !heard.includes(id))
              const place = plot.chapters.at(-1)?.place
              return (
                <li key={plot.id}>
                  <button type="button" onClick={() => open({ kind: 'plot', id: plot.id })} className="group relative block h-52 w-full overflow-hidden rounded-3xl text-left">
                    {isSpot(place) && <Image src={spotOf(place).picture} alt="" fill sizes="26rem" className="scale-105 object-cover blur-[3px]" />}
                    {cast(plot.who.slice(0, 2)).map((spirit, index) => (
                      <span key={spirit.slug} className={`absolute inset-y-0 w-3/5 [mask-image:linear-gradient(to_right,transparent,black_25%,black_75%,transparent)] ${index ? 'right-0' : 'left-0'}`}>
                        <Image src={spirit.teaserUrl} unoptimized={isPrivate(spirit.teaserUrl)} alt="" fill sizes="16rem" className="object-cover object-[50%_15%] transition-transform duration-500 group-hover:scale-105" />
                      </span>
                    ))}
                    <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 via-50% to-transparent" />
                    <span className="absolute inset-x-4 bottom-3.5 leading-snug">
                      <span className="block text-2xl leading-tight font-extrabold">{plot.title}</span>
                      <span className="block text-white/80">
                        {KINDS[plot.kind] ?? 'Story'}, {plot.voting ? <span className="font-semibold text-lit">You decide the end today</span> : plot.outcome ? 'it is over' : `part ${plot.chapters.length}`}
                        {fresh && !plot.voting && <span className="ml-2 font-semibold text-lit">New</span>}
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
      <button type="button" onClick={onClose} aria-label="Close" className="absolute top-[calc(env(safe-area-inset-top)+0.75rem)] right-3 grid size-11 place-items-center rounded-full bg-black/50 backdrop-blur-md hover:bg-black/70">
        <X aria-hidden className="size-5" />
      </button>
    </Dialog>
  )
}

const Hearts = ({ count }: { count: number }) => (
  <span className="flex items-center gap-1.5 font-semibold tabular-nums">
    <Heart aria-hidden className="size-4 text-[#ff6b81]" fill="currentColor" /> {count}
  </span>
)

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="px-5">
      <h2 className="text-2xl font-extrabold tracking-tight">{title}</h2>
      {children}
    </section>
  )
}
