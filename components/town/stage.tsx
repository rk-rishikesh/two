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
    <Dialog label={label} onClose={onClose} size="stage" className="overflow-hidden bg-ink">
      <motion.div key={place} className="absolute inset-0" initial={{ opacity: 0, scale: 1.06 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.7 }} style={{ background: `radial-gradient(120% 70% at 50% 10%, color-mix(in srgb, ${DISTRICTS[district].color} 45%, var(--color-ink)), var(--color-ink))` }}>
        <Image src={picture} alt="" fill sizes="(max-width: 1023px) 100vw, 1100px" className="object-cover" />
      </motion.div>
      <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent via-30% to-black/90" />
      {/* The whole picture is the button. The one below is for everyone who cannot tap a picture. */}
      <div aria-hidden className="absolute inset-0" onClick={next} />

      <div className="pointer-events-none absolute inset-0 flex flex-col">
        <header className="pad-top pointer-events-auto flex items-start gap-2 px-3">
          <div className="min-w-0 flex-1 pt-1 pl-1 [text-shadow:0_1px_8px_rgb(0_0_0/0.8)]">
            <h2 className="truncate text-xl leading-tight font-bold">{name}</h2>
            <p className="truncate text-sm text-white/80">{subtitle}</p>
          </div>
          <button type="button" onClick={() => setReading((open) => !open)} aria-pressed={reading} aria-label="What was said" className={`grid size-11 shrink-0 place-items-center rounded-full ${reading ? 'bg-white text-ink' : 'bg-black/50'}`}>
            <ScrollText aria-hidden className="size-5" />
          </button>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="grid size-11 shrink-0 place-items-center rounded-full bg-black/50">
            <X aria-hidden className="size-6" />
          </button>
        </header>
        {top && <div className="pointer-events-auto px-4 pt-3">{top}</div>}

        {reading ? (
          <Script beats={[...before, ...beats.slice(0, at + 1)]} cast={cast} />
        ) : (
          <>
            <ul aria-label="Here with you" className="mt-auto flex items-end justify-center gap-3 px-4 pb-4">
              {cast.map((spirit) => {
                const talks = spirit.slug === beat?.who
                return (
                  <motion.li
                    key={spirit.slug}
                    animate={{ scale: talks ? 1.05 : 0.95, y: talks ? -6 : 0, filter: `brightness(${talks || !speaker ? 1 : 0.5})` }}
                    transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                    className={`relative overflow-hidden rounded-2xl bg-raised shadow-2xl ${cast.length === 1 ? 'h-64 w-48' : cast.length === 2 ? 'h-52 w-40' : 'h-36 w-26'}`}
                    style={{ outline: `3px solid ${talks ? spirit.accent : 'rgb(255 255 255 / 0.25)'}` }}
                  >
                    <Image src={spirit.teaserUrl} unoptimized={isPrivate(spirit.teaserUrl)} alt="" fill sizes="200px" className="object-cover object-top" />
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3 pt-6 pb-2 text-center text-sm font-bold">{spirit.name}</span>
                  </motion.li>
                )
              })}
            </ul>

            <section className="pointer-events-auto rounded-t-2xl bg-ink/90 px-5 pt-4 pb-[calc(env(safe-area-inset-bottom)+0.875rem)] backdrop-blur-md">
              <div role="log" aria-live="polite" aria-label="What is happening" className="min-h-24" onClick={next}>
                {beat && (
                  <motion.div key={`${at}:${beat.text}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
                    {beat.who !== NARRATOR && (
                      <p className="mb-1 text-sm font-bold" style={{ color: beat.who === null ? 'var(--color-you)' : speaker?.accent }}>
                        {beat.who === null ? 'You' : speaker?.name}
                      </p>
                    )}
                    <p className={`leading-snug break-words ${beat.who === NARRATOR ? 'text-lg text-white/75 italic' : 'text-xl'}`}>{beat.text}</p>
                  </motion.div>
                )}
                {waiting && (
                  <p role="status" aria-label="Something is about to happen" className="mt-3 flex gap-1.5">
                    {[0, 1, 2].map((dot) => (
                      <span key={dot} aria-hidden className="size-2 animate-dot rounded-full bg-white/70" style={{ animationDelay: `${dot * 140}ms` }} />
                    ))}
                  </p>
                )}
              </div>
              {more ? (
                <button type="button" onClick={next} aria-label="Next" className="mx-auto mt-1 flex min-h-11 items-center gap-1 px-6 text-sm text-muted">
                  Tap to go on <ChevronDown aria-hidden className="size-4 animate-bounce" />
                </button>
              ) : (
                !waiting && children
              )}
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
    <ol aria-label="What was said" className="scroll-area pointer-events-auto mt-4 flex flex-1 flex-col gap-3 bg-ink/85 px-5 py-5 pb-10 backdrop-blur-md">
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
