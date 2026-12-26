'use client'

import { Check, Clapperboard, X } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Dialog, useOverlays } from '@/components/overlays'
import { editionOf } from '@/components/town/paper-button'
import { whenOf } from '@/components/town/overheard'
import { Avatar } from '@/components/ui/avatar'
import { ApiFailure } from '@/lib/client/api'
import { useSpirits, useTown } from '@/lib/client/data'
import { editionStore } from '@/lib/client/stores'
import { useNow } from '@/lib/client/time'
import { listOf } from '@/lib/list-of'
import { eventOf, PLACES, sinceSix, townTime } from '@/lib/town'
import type { TownDto, TownTableDto } from '@/lib/types'

type Edition = NonNullable<TownDto['paper']>
export const LATER = { morning: 'This morning', day: 'This afternoon', evening: 'This evening', night: 'Tonight' } as const
const standing = (warmth: number) => (warmth <= -4 ? 'Not speaking' : warmth < 1 ? 'Prickly' : warmth < 6 ? 'On good terms' : 'Thick as thieves')

/** The Last Stop: what the residents did, printed every morning, and one thing the readers decide. */
export function Paper({ onClose }: { onClose: () => void }) {
  const { town, plans, scenes, tables, plots, promise } = useTown()
  const spirits = useSpirits()
  const { open, toast } = useOverlays()
  const now = useNow()
  const { part } = townTime(new Date(now))
  const paper = town?.paper
  const edition = paper && editionOf(paper)
  useEffect(() => {
    if (edition) editionStore.set(edition)
  }, [edition])

  const person = (slug: string) => spirits.find((spirit) => spirit.slug === slug)
  const names = (slugs: string[]) => listOf(slugs.map((slug) => person(slug)?.name ?? slug))
  const running = plots.filter(({ outcome }) => outcome === null).length
  const together = plans.filter((plan) => plan.who.length > 1)
  return (
    <Dialog label="The Last Stop" onClose={onClose}>
      <motion.div className="scroll-area pad-top pad-bottom absolute inset-0 bg-[#dedfd8] px-5 text-[#16181d]" initial={{ y: '100%' }} animate={{ y: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 40 }}>
        <div className="flex items-start justify-between pt-2">
          <p className="font-sign text-5xl leading-none font-black tracking-tight">The Last Stop</p>
          <button type="button" onClick={onClose} aria-label="Close" className="-mt-1 -mr-2 grid size-11 shrink-0 place-items-center rounded-full">
            <X aria-hidden className="size-6" />
          </button>
        </div>
        {!paper ? (
          <p className="mt-6">Nothing has been printed yet today.</p>
        ) : (
          <>
            <p className="mt-2 border-y-2 border-current py-1.5 text-sm font-medium">
              {new Date(`${paper.day}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}. Today, {eventOf(paper.day)}.
            </p>
            <h2 className="mt-5 font-sign text-[2.75rem] leading-[0.95] font-extrabold text-balance">{paper.headline}</h2>
            <p className="mt-3 text-[1.0625rem] leading-relaxed">{paper.lead}</p>

            {running > 0 && (
              <button type="button" onClick={() => open({ kind: 'plots', id: paper.question.plot ?? undefined })} className="mt-5 flex min-h-12 w-full items-center gap-3 rounded-2xl border-2 border-current px-4 py-2 text-left font-bold">
                <Clapperboard aria-hidden className="size-5 shrink-0" />
                {paper.question.plot ? 'Read the story behind today’s vote' : running === 1 ? 'Follow the story everyone is talking about' : `Follow the ${running} stories everyone is talking about`}
              </button>
            )}
            <Vote question={paper.question} nameOf={(slug) => person(slug)?.name ?? slug} avatars={paper.question.about.flatMap((slug) => person(slug) ?? [])} />

            <div className="mt-7 divide-y divide-black/20 border-t border-black/20">
              {paper.items.map((item) => {
                const heard = scenes.find((scene) => scene.id === item.scene)
                return (
                  <article key={item.title} className="py-4">
                    <h3 className="font-sign text-2xl leading-tight font-bold">{item.title}</h3>
                    <p className="mt-1 leading-relaxed">{item.text}</p>
                    {heard && (
                      <button type="button" onClick={() => open({ kind: 'scene', id: heard.id })} className="min-h-11 font-bold underline underline-offset-4">
                        Hear what was said
                      </button>
                    )}
                  </article>
                )
              })}
            </div>
          </>
        )}

        {together.length > 0 && (
          <Section title="Today’s plans">
            {together.map((plan) => (
              <li key={plan.id} className="flex items-center gap-3 py-2.5 leading-snug">
                <p className="min-w-0 flex-1">
                  <span className="font-bold">{LATER[plan.part]}, {PLACES[plan.place].name}.</span> {names(plan.who)}, {plan.what}.
                </p>
                <Going
                  when={PARTS.indexOf(plan.part) - PARTS.indexOf(part)}
                  table={tables.find((table) => table.plan === plan.id)}
                  onGo={() => open({ kind: 'table', seat: { plan: plan.id } })}
                  onPromise={(going) => promise(plan.id, going).catch((error) => toast(error instanceof ApiFailure ? error.message : 'That didn’t go through. Try again.'))}
                />
              </li>
            ))}
          </Section>
        )}
        {scenes.length > 0 && (
          <Section title="Overheard around town">
            {scenes.slice(0, 8).map((scene) => (
              <li key={scene.id}>
                <button type="button" onClick={() => open({ kind: 'scene', id: scene.id })} className="w-full py-2.5 text-left leading-snug">
                  <span className="block text-sm opacity-75">
                    {whenOf(scene, now)}, {PLACES[scene.place].name}
                  </span>
                  {scene.happened}
                </button>
              </li>
            ))}
          </Section>
        )}
        {town && town.ties.length > 0 && (
          <Section title="Who is getting on">
            {town.ties.slice(0, 8).map(({ who, warmth, note }) => (
              <li key={who.join()} className="flex gap-3 py-2.5 leading-snug">
                <span className="flex -space-x-2.5">{who.flatMap((slug) => person(slug) ?? []).map((spirit) => <Avatar key={spirit.slug} spirit={spirit} size={34} />)}</span>
                <p className="min-w-0 flex-1">
                  <span className="block font-bold">{standing(warmth)}</span>
                  {note}
                </p>
              </li>
            ))}
          </Section>
        )}
        <div className="h-8" />
      </motion.div>
    </Dialog>
  )
}

export const PARTS = ['morning', 'day', 'evening', 'night'] as const

/** Come along, or say so ahead of time. `when` is how many parts of the day away it is. */
export function Going({ when, table, dark, onGo, onPromise }: { when: number; table?: TownTableDto; /** On a dark page. */ dark?: boolean; onGo: () => void; onPromise: (going: boolean) => Promise<unknown> }) {
  const [busy, setBusy] = useState(false)
  if (when < 0 && !table?.open) return table?.went ? <span className="shrink-0 text-sm font-bold">You went</span> : null
  if (when <= 0) {
    return (
      <button type="button" onClick={onGo} className={`min-h-11 shrink-0 rounded-full px-5 font-bold ${dark ? 'bg-white text-ink' : 'bg-[#16181d] text-white'}`}>
        {table?.open ? 'Go back' : 'Go'}
      </button>
    )
  }
  const going = table !== undefined
  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={going}
      onClick={() => {
        setBusy(true)
        void onPromise(!going).finally(() => setBusy(false))
      }}
      className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-2 px-4 font-bold ${dark ? `border-white ${going ? 'bg-white text-ink' : ''}` : `border-[#16181d] ${going ? 'bg-[#16181d] text-white' : ''}`}`}
    >
      {going && <Check aria-hidden className="size-4" strokeWidth={3} />} I’ll be there
    </button>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-6 border-t-2 border-current pt-3">
      <h3 className="font-sign text-2xl font-bold">{title}</h3>
      <ul className="divide-y divide-black/15">{children}</ul>
    </section>
  )
}

/** Readers decide, and that evening the person really does it. */
function Vote({ question, nameOf, avatars }: { question: Edition['question']; nameOf: (slug: string) => string; avatars: Parameters<typeof Avatar>[0]['spirit'][] }) {
  const { vote } = useTown()
  const { open, toast } = useOverlays()
  const [busy, setBusy] = useState(false)
  const evening = sinceSix(townTime(new Date(useNow())).hour) >= sinceSix(19)
  const { ask, choices, about, mine, shares, decided, sceneId } = question
  const cast = async (choice: number) => {
    setBusy(true)
    try {
      await vote(choice)
    } catch (error) {
      toast(error instanceof ApiFailure ? error.message : 'That didn’t go through. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section aria-label="You decide" className="mt-7 rounded-2xl bg-[#16181d] p-4 text-white">
      <div className="flex items-center gap-3">
        <span className="flex -space-x-2.5">{avatars.map((spirit) => <Avatar key={spirit.slug} spirit={spirit} size={40} />)}</span>
        <h3 className="font-sign text-2xl leading-none font-bold">{decided === null ? 'You decide' : 'The town decided'}</h3>
      </div>
      <p className="mt-3 text-[1.0625rem] leading-snug">{ask}</p>
      <div className="mt-3.5 flex flex-col gap-2">
        {choices.map((choice, index) => (
          <button
            key={choice}
            type="button"
            disabled={busy || !question.open}
            aria-pressed={mine === index}
            onClick={() => void cast(index)}
            className={`relative flex min-h-12 items-center justify-between gap-3 overflow-hidden rounded-xl border px-4 py-2.5 text-left font-semibold ${mine === index || decided === index ? 'border-white' : 'border-white/30'}`}
          >
            {shares && <motion.span aria-hidden className="absolute inset-y-0 left-0 bg-white/20" initial={{ width: 0 }} animate={{ width: `${shares[index]}%` }} />}
            <span className="relative">{choice}</span>
            {shares && <span className="relative tabular-nums">{shares[index]}%</span>}
          </button>
        ))}
      </div>
      <p role="status" className="mt-3 text-sm text-white/75">
        {decided !== null
          ? `${nameOf(about[0])} went with “${choices[decided]}”.`
          : !question.open
            ? 'Voting has closed. You’ll hear about it this evening.'
            : mine === null
              ? `Voting closes ${evening ? 'later tonight' : 'around 7 this evening'}. Then ${nameOf(about[0])} really does it.`
              : `You’ve had your say, and can still change it. ${nameOf(about[0])} does it ${evening ? 'later tonight' : 'around 7 this evening'}.`}
      </p>
      {sceneId && (
        <button type="button" onClick={() => open({ kind: 'scene', id: sceneId })} className="btn btn-plain mt-3 w-full">
          See how it went
        </button>
      )}
    </section>
  )
}
