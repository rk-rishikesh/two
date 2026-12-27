'use client'

import { ChevronDown, ScrollText, X } from 'lucide-react'
import { motion } from 'motion/react'
import Image from 'next/image'
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { Dialog } from '@/components/overlays'
import { isPrivate } from '@/components/ui/avatar'
import { DISTRICTS } from '@/lib/districts'
import { NARRATOR, spotOf, type SpotId } from '@/lib/scene'
import type { PublicSpirit } from '@/lib/types'

/** `who` is null for the user, and NARRATOR for what can be seen happening. */
export type Beat = { who: string | null; text: string }

/**
 * A scene, played one line at a time: the place behind, the people in it, and whoever is talking.
 * Not a chat, because nobody in it is texting. `at` belongs to whoever opens it.
 */
export function Stage({ label, place, cast, subtitle, beats, at, onNext, onClose, closeLabel = 'Back to town', waiting, before = [], top, children }: {
  label: string
  place: SpotId
  cast: PublicSpirit[]
  subtitle: string
  beats: readonly Beat[]
  at: number
  onNext: () => void
  onClose: () => void
  closeLabel?: string
  /** Something is about to happen. */
  waiting?: boolean
  /** Said before the first beat. Only for reading back. */
  before?: readonly Beat[]
  top?: ReactNode
  /** What the user can do, once there is nothing left to play. */
  children?: ReactNode
}) {
  const [reading, setReading] = useState(false)
  const beat = beats[at] as Beat | undefined
  const more = at < beats.length - 1 && !waiting
  const { name, district, picture } = spotOf(place, cast[0]?.name)
  const speaker = cast.find(({ slug }) => slug === beat?.who)
  const next = () => {
    if (more && !reading) onNext()
  }
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'ArrowRight' && !(event.target instanceof HTMLTextAreaElement)) next()
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])

  return (
    <Dialog label={label} onClose={onClose} size="full" className="overflow-clip bg-ink">
      <motion.div key={place} className="absolute inset-0" initial={{ opacity: 0, scale: 1.06 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.7 }} style={{ background: `radial-gradient(120% 70% at 50% 10%, color-mix(in srgb, ${DISTRICTS[district].color} 45%, var(--color-ink)), var(--color-ink))` }}>
        <Image src={picture} alt="" fill sizes="100vw" className="object-cover lg:scale-105 lg:blur-[3px]" />
      </motion.div>
      <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-black/65 via-black/15 via-30% to-black/50" />
      {/* The whole picture is the button. The one below is for everyone who cannot tap a picture. */}
      <div aria-hidden className="absolute inset-0" onClick={next} />

      <div className="pointer-events-none absolute inset-0 flex flex-col">
        <header className="pad-top pointer-events-auto relative z-10 flex items-start gap-2 px-3 lg:gap-3 lg:px-7 lg:pt-6">
          <div className="min-w-0 flex-1 pt-1 pl-1 [text-shadow:0_1px_8px_rgb(0_0_0/0.8)]">
            <h2 className="truncate text-xl leading-tight font-bold lg:text-5xl lg:tracking-tight">{name}</h2>
            <p className="truncate text-sm text-white/85 lg:mt-1.5 lg:text-lg">{subtitle}</p>
          </div>
          <button type="button" onClick={() => setReading((open) => !open)} aria-pressed={reading} aria-label="What was said" className={`grid size-11 shrink-0 place-items-center rounded-full ${reading ? 'bg-white text-ink' : 'bg-black/50'}`}>
            <ScrollText aria-hidden className="size-5" />
          </button>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="grid size-11 shrink-0 place-items-center rounded-full bg-black/50">
            <X aria-hidden className="size-6" />
          </button>
        </header>
        {top && <div className="pointer-events-auto relative z-10 self-start px-4 pt-3 lg:px-8 lg:pt-4">{top}</div>}

        {reading ? (
          <Script beats={[...before, ...beats.slice(0, at + 1)]} cast={cast} />
        ) : (
          <>
            {/* They stand in the room, melting into it at the edges, and whoever talks is in the light. */}
            <ul aria-label="Here with you" className="mx-auto -mt-10 flex min-h-0 w-full max-w-[110rem] flex-1 justify-center px-3 lg:-mt-24 lg:justify-evenly lg:px-[4vw]">
              {cast.map((spirit) => {
                const talks = spirit.slug === beat?.who
                return (
                  <motion.li key={spirit.slug} animate={{ filter: `brightness(${talks || !speaker ? 1 : 0.42})` }} transition={{ duration: 0.35 }} className={`relative min-w-0 flex-1 ${cast.length === 1 ? 'max-w-2xl lg:max-w-[34vw]' : 'lg:max-w-[31vw]'}`} style={{ zIndex: talks ? 1 : 0 }}>
                    <motion.span
                      animate={{ scale: talks ? 1.04 : 1 }}
                      transition={{ type: 'spring', stiffness: 200, damping: 28 }}
                      className={`person absolute -bottom-[42%] origin-bottom ${cast.length > 2 ? '-inset-x-[32%] top-[30%] lg:-inset-x-[14%] lg:top-[12%]' : '-inset-x-[11%] top-[8%]'}`}
                    >
                      <Image src={spirit.teaserUrl} unoptimized={isPrivate(spirit.teaserUrl)} alt="" fill loading="eager" sizes={cast.length === 1 ? '(max-width: 1023px) 100vw, 50vw' : '(max-width: 1023px) 60vw, 50vw'} className="object-cover object-top" />
                    </motion.span>
                    <span className="sr-only">{spirit.name}</span>
                  </motion.li>
                )
              })}
            </ul>

            <section className="pointer-events-auto relative z-10 px-5 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] lg:pb-10">
              <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-28 bottom-0 bg-gradient-to-t from-black via-black/80 via-60% to-transparent" />
              <div className="relative mx-auto max-w-3xl">
              <div role="log" aria-live="polite" aria-label="What is happening" className="flex min-h-24 flex-col justify-end text-center [text-shadow:0_2px_12px_black] lg:min-h-32" onClick={next}>
                {beat && (
                  <motion.div key={`${at}:${beat.text}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
                    {beat.who !== NARRATOR && (
                      <p className="mb-2 font-bold lg:mb-3 lg:text-xl" style={{ color: beat.who === null ? 'var(--color-you)' : speaker?.accent }}>
                        {beat.who === null ? 'You' : speaker?.name}
                      </p>
                    )}
                    <p className={`leading-snug text-balance break-words ${beat.who === NARRATOR ? 'text-lg text-white/80 italic lg:text-2xl' : 'text-[1.375rem] font-medium lg:text-[2.1rem] lg:leading-[1.2]'}`}>{beat.text}</p>
                  </motion.div>
                )}
                {waiting && (
                  <p role="status" aria-label="Something is about to happen" className="mt-3 flex justify-center gap-1.5">
                    {[0, 1, 2].map((dot) => (
                      <span key={dot} aria-hidden className="size-2 animate-dot rounded-full bg-white/70" style={{ animationDelay: `${dot * 140}ms` }} />
                    ))}
                  </p>
                )}
              </div>
              {more ? (
                <button type="button" onClick={next} aria-label="Next" className="mx-auto mt-1 flex min-h-11 items-center gap-1 px-6 text-sm text-white/70">
                  Tap to go on <ChevronDown aria-hidden className="size-4 animate-bounce" />
                </button>
              ) : (
                !waiting && children && <div className="mt-6 lg:mt-10">{children}</div>
              )}
              </div>
            </section>
          </>
        )}
      </div>
    </Dialog>
  )
}

/** Everything so far, as you would read it in a script. */
function Script({ beats, cast }: { beats: readonly Beat[]; cast: PublicSpirit[] }) {
  const end = useRef<HTMLLIElement>(null)
  // In braces: newer browsers return a promise here, which React would take for a clean-up.
  useEffect(() => {
    void end.current?.scrollIntoView({ block: 'end' })
  }, [])
  return (
    <ol aria-label="What was said" className="scroll-area pointer-events-auto mt-4 flex flex-1 flex-col gap-3 bg-ink/85 px-[max(1.25rem,calc(50%-24rem))] py-5 pb-10 backdrop-blur-md lg:text-lg">
      {beats.map((beat, index) => {
        const spirit = cast.find(({ slug }) => slug === beat.who)
        return (
          <li key={index} ref={index === beats.length - 1 ? end : undefined} className={`leading-snug ${beat.who === NARRATOR ? 'text-white/60 italic' : ''}`}>
            {beat.who !== NARRATOR && (
              <span className="mr-2 font-bold" style={{ color: beat.who === null ? 'var(--color-you)' : spirit?.accent }}>
                {beat.who === null ? 'You' : spirit?.name}
              </span>
            )}
            {beat.text}
          </li>
        )
      })}
    </ol>
  )
}
