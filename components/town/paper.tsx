'use client'

import { Heart, Scissors } from 'lucide-react'
import { motion } from 'motion/react'
import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { useOverlays } from '@/components/overlays'
import { Desk } from '@/components/town/desk'
import { Going, LATER, PARTS } from '@/components/town/going'
import { editionOf } from '@/components/town/paper-button'
import { whenOf } from '@/components/town/overheard'
import { Plot } from '@/components/town/plot'
import { isPrivate } from '@/components/ui/avatar'
import { ApiFailure } from '@/lib/client/api'
import { useSpirits, useTown } from '@/lib/client/data'
import { editionStore } from '@/lib/client/stores'
import { useNow } from '@/lib/client/time'
import { listOf } from '@/lib/list-of'
import { eventOf, PLACES, sinceSix, townTime } from '@/lib/town'
import type { PublicSpirit, TownDto } from '@/lib/types'

type Edition = NonNullable<TownDto['paper']>
const standing = (warmth: number) => (warmth <= -4 ? 'Not speaking' : warmth < 1 ? 'Prickly' : warmth < 6 ? 'On good terms' : 'Thick as thieves')

/** The Last Stop: what the residents did, printed every morning, one thing the readers decide, and the stories that run for days. With `story`: open at that one. */
export function Paper({ story, onClose }: { story?: string; onClose: () => void }) {
  const { town, plans, scenes, tables, plots, couples, promise } = useTown()
  const spirits = useSpirits()
  const { open, toast } = useOverlays()
  const now = useNow()
  const { part } = townTime(new Date(now))
  const paper = town?.paper
  const edition = editionOf(paper, plots)
  useEffect(() => {
    editionStore.set(edition)
  }, [edition])
  const page = useRef<HTMLDivElement>(null)
  const turnTo = (id: string) => {
    const part = page.current?.querySelector<HTMLElement>(`[data-part="${id}"]`)
    part?.scrollIntoView({ block: 'center' })
    part?.focus({ preventScroll: true })
  }
  useEffect(() => {
    if (story) turnTo(story)
  }, [story])

  const person = (slug: string) => spirits.find((spirit) => spirit.slug === slug)
  const names = (slugs: string[]) => listOf(slugs.map((slug) => person(slug)?.name ?? slug))
  const leading = paper?.question.plot
  // What is being voted on, what is still going on, how the others ended.
  const stories = [...plots].sort((a, b) => Number(b.id === leading) - Number(a.id === leading) || Number(a.outcome !== null) - Number(b.outcome !== null))
  const together = plans.filter((plan) => plan.who.length > 1)
  const pictured = (paper?.question.about ?? []).flatMap((slug) => person(slug) ?? []).slice(0, 2)
  return (
    <Desk label="The Last Stop" wide still={!!story} onClose={onClose}>
      <div ref={page} className="newsprint px-4 pt-5 pb-10 sm:px-8 lg:px-12 lg:pt-8">
        <header className="text-center">
          <p className="font-head text-[clamp(2.75rem,10vw,6.5rem)] leading-[0.95] font-black tracking-tight">The Last Stop</p>
          {paper && (
            <p className="mt-3 flex flex-col justify-between gap-x-6 border-y-4 border-double border-current py-1.5 text-sm font-medium sm:flex-row lg:text-base">
              <span>{new Date(`${paper.day}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}</span>
              <span className="italic">Today, {eventOf(paper.day)}.</span>
            </p>
          )}
        </header>
        {!paper ? (
          <p className="mt-8 text-center text-xl italic">Nothing has been printed yet today.</p>
        ) : (
          <>
            <div className="mt-5 grid gap-x-8 gap-y-7 lg:grid-cols-[1.75fr_1fr]">
              <article>
                <h2 className="font-head text-[2.1rem] leading-[1.05] font-extrabold text-balance lg:text-[3.4rem]">{paper.headline}</h2>
                {pictured.length > 0 && (
                  <figure className="mt-4">
                    <div className="relative flex aspect-[16/10] gap-0.5 overflow-hidden border border-black/50 lg:aspect-[2/1]">
                      {pictured.map((spirit) => (
                        <span key={spirit.slug} className="relative flex-1">
                          <Image src={spirit.teaserUrl} unoptimized={isPrivate(spirit.teaserUrl)} alt="" fill loading="eager" sizes="(max-width: 1023px) 50vw, 22rem" className="halftone object-cover object-[50%_16%]" />
                        </span>
                      ))}
                      <span aria-hidden className="dots absolute inset-0" />
                    </div>
                    <figcaption className="mt-1.5 text-sm italic">{names(pictured.map(({ slug }) => slug))}.</figcaption>
                  </figure>
                )}
                <p className="mt-3 text-lg leading-relaxed first-letter:float-left first-letter:mt-1 first-letter:mr-2 first-letter:font-head first-letter:text-[3.6rem] first-letter:leading-[0.8] first-letter:font-black lg:text-xl lg:leading-relaxed">{paper.lead}</p>
                {leading && plots.some(({ id }) => id === leading) && (
                  <button type="button" onClick={() => turnTo(leading)} className="mt-2 min-h-11 text-left text-lg font-bold italic underline decoration-1 underline-offset-4 hover:decoration-2">
                    Read the story behind today’s vote
                  </button>
                )}
              </article>
              <Vote question={paper.question} nameOf={(slug) => person(slug)?.name ?? slug} />
            </div>

          </>
        )}

        {stories.length > 0 && (
          <section aria-label="The story so far" className="mt-8 border-t-4 border-double border-current pt-4">
            <h3 className="text-center font-head text-3xl font-black lg:text-4xl">The story so far</h3>
            <div className={`mt-5 ${stories.length > 1 ? 'gap-7 lg:columns-2' : 'mx-auto max-w-2xl'}`}>
              {stories.map((plot, index) => (
                <Plot key={plot.id} plot={plot} index={index} onDecide={() => turnTo('vote')} />
              ))}
            </div>
          </section>
        )}

          {paper && paper.items.length > 0 && (
            <div className="mt-8 grid border-t-4 border-double border-current pt-5 max-lg:divide-y max-lg:divide-black/30 lg:auto-cols-fr lg:grid-flow-col lg:divide-x lg:divide-black/30">
              {paper.items.map((item) => {
                const heard = scenes.find((scene) => scene.id === item.scene)
                return (
                  <article key={item.title} className="max-lg:py-4 max-lg:first:pt-0 lg:px-6 lg:first:pl-0 lg:last:pr-0">
                    <h3 className="font-head text-2xl leading-tight font-bold text-balance">{item.title}</h3>
                    <p className="mt-1.5 text-[1.0625rem] leading-relaxed">{item.text}</p>
                    {heard && (
                      <button type="button" onClick={() => open({ kind: 'scene', id: heard.id })} className="min-h-11 font-bold italic underline decoration-1 underline-offset-4">
                        Hear what was said
                      </button>
                    )}
                  </article>
                )
              })}
            </div>
          )}

        <div className="mt-8 gap-10 lg:columns-2">
          {together.length > 0 && (
            <Section title="Today’s plans">
              {together.map((plan) => (
                <li key={plan.id} className="flex break-inside-avoid items-center gap-3 py-2.5 leading-snug">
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
                <li key={scene.id} className="break-inside-avoid">
                  <button type="button" onClick={() => open({ kind: 'scene', id: scene.id })} className="w-full py-2.5 text-left leading-snug decoration-1 underline-offset-4 hover:underline">
                    <span className="block text-sm italic opacity-80">
                      {whenOf(scene, now)}, {PLACES[scene.place].name}
                    </span>
                    {scene.happened}
                  </button>
                </li>
              ))}
            </Section>
          )}
          {(couples.length > 0 || !!town?.ties.length) && (
            <Section title="Who is getting on">
              {couples.map(({ who, state }) => (
                <li key={who.join()} className="flex break-inside-avoid items-center gap-3 py-2.5 leading-snug">
                  <Mugs who={who.flatMap((slug) => person(slug) ?? [])} />
                  <p className="min-w-0 flex-1">
                    <span className="block font-bold">{state === 'married' ? 'Married' : 'Together'}</span>
                    {names(who)}
                  </p>
                  <Heart aria-hidden className="size-5 text-[#a8321f]" fill={state === 'married' ? 'currentColor' : 'none'} />
                </li>
              ))}
              {town?.ties.slice(0, 8).map(({ who, warmth, note }) => (
                <li key={who.join()} className="flex break-inside-avoid gap-3 py-2.5 leading-snug">
                  <Mugs who={who.flatMap((slug) => person(slug) ?? [])} />
                  <p className="min-w-0 flex-1">
                    <span className="block font-bold">{standing(warmth)}</span>
                    {note}
                  </p>
                </li>
              ))}
            </Section>
          )}
        </div>
      </div>
    </Desk>
  )
}

const Mugs = ({ who }: { who: PublicSpirit[] }) => (
  <span className="flex gap-0.5">
    {who.map((spirit) => (
      <span key={spirit.slug} className="relative h-12 w-10 overflow-hidden border border-black/40">
        <Image src={spirit.avatarUrl} unoptimized={isPrivate(spirit.avatarUrl)} alt="" fill sizes="48px" className="halftone object-cover" />
      </span>
    ))}
  </span>
)

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-7 border-t-2 border-current pt-2">
      <h3 className="break-after-avoid font-head text-2xl font-extrabold">{title}</h3>
      <ul className="divide-y divide-black/20 text-[1.0625rem]">{children}</ul>
    </section>
  )
}

/** Readers decide, and that evening the person really does it. A slip to cut out of the paper and mark with a pen. */
function Vote({ question, nameOf }: { question: Edition['question']; nameOf: (slug: string) => string }) {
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
    <section aria-label="You decide" data-part="vote" tabIndex={-1} className="slip relative self-start border-2 border-dashed border-black/55 p-5 lg:rotate-1">
      <Scissors aria-hidden className="absolute -top-3 left-6 size-6 text-black/70" />
      <h3 className="font-head text-3xl leading-tight font-black">{decided === null ? 'You decide' : 'The town decided'}</h3>
      <p className="mt-2 text-lg leading-snug">{ask}</p>
      <div className="mt-3 flex flex-col divide-y divide-black/25 border-y border-black/25">
        {choices.map((choice, index) => {
          const isMarked = mine === index
          return (
            <button
              key={choice}
              type="button"
              disabled={busy || !question.open}
              aria-pressed={isMarked}
              onClick={() => void cast(index)}
              className="group relative flex min-h-14 items-center gap-3 px-1 py-2.5 text-left text-lg leading-tight font-semibold enabled:hover:bg-black/5"
            >
              {shares && <motion.span aria-hidden className="absolute inset-y-1 left-0 bg-[#d9a23b]/35" initial={{ width: 0 }} animate={{ width: `${shares[index]}%` }} />}
              <span aria-hidden className="relative grid size-7 shrink-0 place-items-center border-2 border-current">
                {(isMarked || question.open) && <span className={`absolute -top-5 -left-0.5 font-hand text-[3.4rem] leading-none font-bold text-[#1f3f8f] ${isMarked ? '' : 'opacity-0 group-hover:opacity-25'}`}>x</span>}
              </span>
              <span className="relative min-w-0 flex-1">{choice}</span>
              {shares && <span className="relative font-bold tabular-nums">{shares[index]}%</span>}
            </button>
          )
        })}
      </div>
      <p role="status" className={decided === null ? 'mt-3 leading-snug italic' : 'stamp mt-4 -rotate-2 px-3 py-2 text-lg leading-tight'}>
        {decided !== null
          ? `${nameOf(about[0])} went with “${choices[decided]}”.`
          : !question.open
            ? 'Voting has closed. You’ll hear about it this evening.'
            : mine === null
              ? `Voting closes ${evening ? 'later tonight' : 'around 7 this evening'}. Then ${nameOf(about[0])} really does it.`
              : `You’ve had your say, and can still change it. ${nameOf(about[0])} does it ${evening ? 'later tonight' : 'around 7 this evening'}.`}
      </p>
      {sceneId && (
        <button type="button" onClick={() => open({ kind: 'scene', id: sceneId })} className="press press-dark mt-4 w-full">
          See how it went
        </button>
      )}
    </section>
  )
}
