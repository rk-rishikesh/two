'use client'

import { Clapperboard, Heart, X } from 'lucide-react'
import { motion } from 'motion/react'
import { Dialog, useOverlays } from '@/components/overlays'
import { whenOf } from '@/components/town/overheard'
import { Going, LATER, PARTS } from '@/components/town/paper'
import { Avatar } from '@/components/ui/avatar'
import { ApiFailure } from '@/lib/client/api'
import { useSpirits, useTown } from '@/lib/client/data'
import { useSeenStories } from '@/lib/client/stores'
import { useNow } from '@/lib/client/time'
import { listOf } from '@/lib/list-of'
import { PLACES, townTime } from '@/lib/town'
import type { PlotDto } from '@/lib/types'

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
      className="glass absolute top-[calc(env(safe-area-inset-top)+10.25rem)] left-3 grid size-11 place-items-center rounded-full"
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
  const ongoing = running.map((plot) => <Plot key={plot.id} plot={plot} />)
  const ended = over.length > 0 && (
    <>
      <h3 className="mt-9 font-sign text-2xl font-bold">How it ended</h3>
      {over.map((plot) => <Plot key={plot.id} plot={plot} />)}
    </>
  )
  return (
    <Dialog label="Storylines" onClose={onClose}>
      <motion.div className="scroll-area pad-top pad-bottom absolute inset-0 bg-ink px-4" initial={{ y: '100%' }} animate={{ y: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 40 }}>
        <div className="flex items-center justify-between pt-2 pl-1">
          <h2 className="font-sign text-4xl leading-none font-extrabold">Storylines</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-11 shrink-0 place-items-center rounded-full">
            <X aria-hidden className="size-6" />
          </button>
        </div>
        {!plots.length && <p className="mt-6 pl-1 text-muted">Nothing has happened yet today. Give them an hour.</p>}
        {isOverFirst ? ended : ongoing}
        {isOverFirst ? ongoing : ended}
        {couples.length > 0 && (
          <section className="mt-9">
            <h3 className="font-sign text-2xl font-bold">Who is with whom</h3>
            <ul className="mt-2 divide-y divide-line">
              {couples.map(({ who, state }) => (
                <li key={who.join()} className="flex items-center gap-3 py-3">
                  <span className="flex -space-x-2.5">{who.flatMap((slug) => person(slug) ?? []).map((spirit) => <Avatar key={spirit.slug} spirit={spirit} size={38} />)}</span>
                  <p className="min-w-0 flex-1 leading-snug">
                    <span className="block font-bold">{listOf(who.map((slug) => person(slug)?.name ?? slug))}</span>
                    <span className="text-muted">{state === 'married' ? 'Married' : 'Together'}</span>
                  </p>
                  <Heart aria-hidden className="size-5 text-lit" fill={state === 'married' ? 'currentColor' : 'none'} />
                </li>
              ))}
            </ul>
          </section>
        )}
        <div className="h-8" />
      </motion.div>
    </Dialog>
  )
}

function Plot({ plot }: { plot: PlotDto }) {
  const { tables, promise } = useTown()
  const spirits = useSpirits()
  const heard = useSeenStories()
  const { open, toast } = useOverlays()
  const now = useNow()
  const time = townTime(new Date(now))
  const { title, premise, who, chapters, next, voting, outcome, kind } = plot
  const cast = who.flatMap((slug) => spirits.find((spirit) => spirit.slug === slug) ?? [])
  return (
    <article aria-label={title} className="mt-4 rounded-3xl bg-card p-4">
      <div className="flex items-start gap-3">
        <span className="flex shrink-0 -space-x-3">{cast.map((spirit) => <Avatar key={spirit.slug} spirit={spirit} size={48} />)}</span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[#ffb53d]">{KINDS[kind] ?? 'Story'}</p>
          <h3 className="font-sign text-2xl leading-tight font-bold">{title}</h3>
        </div>
      </div>
      <p className="mt-3 leading-snug text-white/85">{premise}</p>
      <ol className="mt-4 border-l-2 border-white/15 pl-4">
        {chapters.map((chapter) => (
          <li key={chapter.id} className="relative pb-1">
            <span aria-hidden className={`absolute top-3.5 -left-[1.4rem] size-2.5 rounded-full ${heard.includes(chapter.id) ? 'bg-white/35' : 'bg-[#ffb53d]'}`} />
            <button type="button" onClick={() => open({ kind: 'scene', id: chapter.id })} className="w-full py-2 text-left leading-snug">
              <span className="block text-sm text-muted">
                {whenOf(chapter, now)}, {PLACES[chapter.place].name}
              </span>
              {chapter.happened}
            </button>
          </li>
        ))}
      </ol>
      {next && (
        <div className="mt-2 flex items-center gap-3 rounded-2xl bg-white/[0.07] p-3">
          <p className="min-w-0 flex-1 leading-snug">
            <span className="block text-sm text-muted">What happens next</span>
            <span className="font-semibold">
              {next.day === time.day ? LATER[next.part] : `Tomorrow ${next.part === 'day' ? 'afternoon' : next.part}`}, {PLACES[next.place].name}
            </span>
          </p>
          {next.day === time.day && (
            <Going
              dark
              when={PARTS.indexOf(next.part) - PARTS.indexOf(time.part)}
              table={tables.find((table) => table.plan === next.plan)}
              onGo={() => open({ kind: 'table', seat: { plan: next.plan } })}
              onPromise={(going) => promise(next.plan, going).catch((error) => toast(error instanceof ApiFailure ? error.message : 'That didn’t go through. Try again.'))}
            />
          )}
        </div>
      )}
      {voting && (
        <button type="button" onClick={() => open({ kind: 'paper' })} className="btn btn-lit mt-3 w-full">
          Decide how it ends
        </button>
      )}
      {outcome && <p className="mt-2 rounded-2xl bg-[#ffb53d] p-3.5 leading-snug font-semibold text-ink">{outcome}</p>}
    </article>
  )
}
