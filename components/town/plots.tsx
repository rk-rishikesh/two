'use client'

import { Clapperboard, Heart } from 'lucide-react'
import { motion } from 'motion/react'
import { Dialog, useOverlays } from '@/components/overlays'
import { PutAway, Snapshot } from '@/components/town/desk'
import { whenOf } from '@/components/town/overheard'
import { Going, LATER, PARTS } from '@/components/town/paper'
import { ApiFailure } from '@/lib/client/api'
import { useSpirits, useTown } from '@/lib/client/data'
import { useSeenStories } from '@/lib/client/stores'
import { useNow } from '@/lib/client/time'
import { listOf } from '@/lib/list-of'
import { PLACES, townTime } from '@/lib/town'
import type { PlotDto, PublicSpirit } from '@/lib/types'

const KINDS: Record<string, string> = { love: 'Love story', wedding: 'Wedding', trouble: 'Trouble at home', feud: 'Feud', venture: 'Big plans', contest: 'Contest', whodunnit: 'Whodunnit', crossroads: 'Big decision', past: 'Old business', scheme: 'Scheme', housemates: 'Housemates', party: 'Party' }

export function PlotsButton() {
  const { open } = useOverlays()
  const { plots } = useTown()
  const heard = useSeenStories()
  if (!plots.length) return null
  const fresh = plots.some(({ chapters }) => !heard.includes(chapters.at(-1)!.id))
  return (
    <button
      type="button"
      onClick={() => open({ kind: 'plots' })}
      aria-label={fresh ? 'Storylines, something new happened' : 'Storylines'}
      className="glass relative grid size-11 place-items-center rounded-full"
    >
      <Clapperboard aria-hidden className="size-5" />
      {fresh && <span aria-hidden className="absolute top-0 right-0 size-3 rounded-full border-2 border-ink bg-[#ffb53d]" />}
    </button>
  )
}

/** What is going on in people's lives, to be caught up on in a minute. */
export function Plots({ first, onClose }: { first?: string; onClose: () => void }) {
  const { plots, couples } = useTown()
  const spirits = useSpirits()
  const person = (slug: string) => spirits.find((spirit) => spirit.slug === slug)
  const running = plots.filter(({ outcome }) => outcome === null).sort((a, b) => Number(b.id === first) - Number(a.id === first) || Number(b.voting) - Number(a.voting))
  const over = plots.filter(({ outcome }) => outcome !== null).sort((a, b) => Number(b.id === first) - Number(a.id === first))
  const isOverFirst = over.some(({ id }) => id === first)
  const shown = isOverFirst ? [...over, ...running] : [...running, ...over]
  return (
    <Dialog label="Storylines" onClose={onClose} size="full" className="cork overflow-clip bg-[#6b4a2a]">
      <h2 className="absolute top-[calc(env(safe-area-inset-top)+0.9rem)] left-4 z-10 font-head text-3xl font-black [text-shadow:0_2px_6px_rgb(0_0_0/0.7)] lg:inset-x-0 lg:top-0 lg:grid lg:h-[15%] lg:place-items-center lg:text-[clamp(2rem,7vh,4rem)] lg:text-[#ffe2ae]">Storylines</h2>
      <div className="scroll-area absolute inset-x-0 top-[calc(env(safe-area-inset-top)+4rem)] bottom-0 px-4 pt-3 pb-10 lg:top-[15.6%] lg:right-[8%] lg:bottom-[13.2%] lg:left-[7.6%] lg:px-7 lg:pt-7">
        {!plots.length && <p className="slip pin relative mx-auto mt-10 max-w-sm rotate-1 p-6 text-center text-lg">Nothing has happened yet today. Give them an hour.</p>}
        <div className={shown.length + couples.length > 1 ? 'gap-7 lg:columns-2 min-[1500px]:columns-3' : 'mx-auto max-w-xl'}>
          {shown.map((plot, index) => <Plot key={plot.id} plot={plot} index={index} />)}
          {couples.length > 0 && (
            <section className="slip pin relative mb-8 break-inside-avoid -rotate-1 p-5">
              <h3 className="font-head text-2xl font-extrabold">Who is with whom</h3>
              <ul className="mt-3 flex flex-col gap-4">
                {couples.map(({ who, state }) => (
                  <li key={who.join()} className="flex items-center gap-4">
                    <Snapshots who={who.flatMap((slug) => person(slug) ?? [])} size="w-14" />
                    <p className="min-w-0 flex-1 leading-snug">
                      <span className="block text-lg font-bold">{listOf(who.map((slug) => person(slug)?.name ?? slug))}</span>
                      <span className="italic">{state === 'married' ? 'Married' : 'Together'}</span>
                    </p>
                    <Heart aria-hidden className="size-6 text-[#a8321f]" fill={state === 'married' ? 'currentColor' : 'none'} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
      <PutAway onClose={onClose} />
    </Dialog>
  )
}

const Snapshots = ({ who, size }: { who: PublicSpirit[]; size: string }) => (
  <span className="flex shrink-0 -space-x-3">{who.map((spirit, index) => <Snapshot key={spirit.slug} spirit={spirit} className={`${size} ${index % 2 ? 'translate-y-1.5 rotate-6' : '-rotate-4'}`} />)}</span>
)

const TILT = ['-rotate-1', 'rotate-1', 'rotate-[0.4deg]', '-rotate-[0.6deg]']

/** One story, on one sheet: who, what it is about, and what has happened so far in somebody's handwriting. */
function Plot({ plot, index }: { plot: PlotDto; index: number }) {
  const { tables, promise } = useTown()
  const spirits = useSpirits()
  const heard = useSeenStories()
  const { open, toast } = useOverlays()
  const now = useNow()
  const time = townTime(new Date(now))
  const { title, premise, who, chapters, next, voting, outcome, kind } = plot
  const cast = who.flatMap((slug) => spirits.find((spirit) => spirit.slug === slug) ?? [])
  return (
    <motion.div className="mb-8 break-inside-avoid pt-2" initial={{ opacity: 0, y: -26 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(index, 6) * 0.07 }}>
      <article aria-label={title} className={`slip pin relative p-5 ${TILT[index % TILT.length]}`}>
        <div className="flex items-center gap-4">
          <Snapshots who={cast.slice(0, 3)} size={cast.length > 2 ? 'w-16' : 'w-[5.5rem]'} />
          <div className="min-w-0 flex-1">
            <p className="font-hand text-2xl leading-none font-bold text-[#a8321f]">{KINDS[kind] ?? 'Story'}</p>
            <h3 className="mt-1 font-head text-2xl leading-[1.1] font-extrabold text-balance">{title}</h3>
          </div>
        </div>
        <p className="mt-4 text-[1.0625rem] leading-snug">{premise}</p>
        <ol className="mt-3 divide-y divide-dashed divide-black/25 border-y border-dashed border-black/25">
          {chapters.map((chapter) => (
            <li key={chapter.id}>
              <button type="button" onClick={() => open({ kind: 'scene', id: chapter.id })} className="w-full px-1 py-2.5 text-left hover:bg-black/5">
                <span className="block text-sm italic opacity-80">
                  {whenOf(chapter, now)}, {PLACES[chapter.place].name}
                  {!heard.includes(chapter.id) && <span className="ml-2 font-bold text-[#a8321f] not-italic">New</span>}
                </span>
                <span className="block font-hand text-[1.45rem] leading-[1.1] font-semibold text-[#1f356f]">{chapter.happened}</span>
              </button>
            </li>
          ))}
        </ol>
        {next && (
          <div className="mt-3 flex items-center gap-3">
            <p className="min-w-0 flex-1 leading-snug">
              <span className="block text-sm italic opacity-80">What happens next</span>
              <span className="text-[1.0625rem] font-bold">
                {next.day === time.day ? LATER[next.part] : `Tomorrow ${next.part === 'day' ? 'afternoon' : next.part}`}, {PLACES[next.place].name}
              </span>
            </p>
            {next.day === time.day && (
              <Going
                when={PARTS.indexOf(next.part) - PARTS.indexOf(time.part)}
                table={tables.find((table) => table.plan === next.plan)}
                onGo={() => open({ kind: 'table', seat: { plan: next.plan } })}
                onPromise={(going) => promise(next.plan, going).catch((error) => toast(error instanceof ApiFailure ? error.message : 'That didn’t go through. Try again.'))}
              />
            )}
          </div>
        )}
        {voting && (
          <button type="button" onClick={() => open({ kind: 'paper' })} className="press press-dark mt-4 w-full">
            Decide how it ends
          </button>
        )}
        {outcome && <p className="stamp mt-4 -rotate-1 px-3 py-2 text-lg leading-tight">{outcome}</p>}
      </article>
    </motion.div>
  )
}
