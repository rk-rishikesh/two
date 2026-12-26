'use client'

import { Hand, MapPin, MessageSquare, Plus } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useOverlayOpen, useOverlays } from '@/components/overlays'
import { useWhereabouts } from '@/components/thread/setting'
import { Avatar, isPrivate } from '@/components/ui/avatar'
import { useBonds, useInbox, useSpirits } from '@/lib/client/data'
import { useSpark } from '@/lib/client/spark'
import { tasteStore } from '@/lib/client/stores'
import { spotOf } from '@/lib/scene'
import { tasteScore } from '@/lib/taste'
import { PLACES } from '@/lib/town'
import type { PublicSpirit } from '@/lib/types'

/** One of them as large as the window, where they are right now, and everybody else a face away. A phone goes through them as cards. */
export function Browse() {
  const spirits = useSpirits()
  const bonds = useBonds()
  const taste = tasteStore.use()
  const { introductions } = useInbox()
  const { open } = useOverlays()
  const covered = useOverlayOpen()
  const [picked, setPicked] = useState<string | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const row = useRef<HTMLUListElement>(null)

  const introduced = (slug: string) => introductions.find((one) => one.slug === slug)
  const people = spirits.toSorted((a, b) => Number(!!introduced(b.slug)) - Number(!!introduced(a.slug)) || tasteScore(b, taste) - tasteScore(a, taste))
  const shown = people.find(({ slug }) => slug === picked) ?? people.find(({ slug }) => !bonds.has(slug)) ?? people[0]
  const at = people.indexOf(shown)
  const beside = [people.at(at - 1), people[(at + 1) % people.length]].filter((spirit) => spirit !== undefined)

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (covered || !root.current?.offsetParent || event.metaKey || event.ctrlKey || event.altKey) return
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (step) setPicked(people.at((at + step) % people.length)!.slug)
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])
  useEffect(() => {
    if (picked) row.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [picked])

  if (!shown) return null
  return (
    <div ref={root} className="absolute inset-0 hidden overflow-clip bg-black lg:block">
      <h1 className="sr-only">People</h1>
      <AnimatePresence initial={false}>
        <motion.div key={shown.slug} aria-hidden className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.45 }}>
          <Portrait spirit={shown} />
        </motion.div>
      </AnimatePresence>
      {/* So that the next one is there the moment they are asked for. */}
      <div aria-hidden className="pointer-events-none absolute top-0 right-0 h-px w-px opacity-0">
        {beside.map((spirit) => <Image key={spirit.slug} src={spirit.teaserUrl} unoptimized={isPrivate(spirit.teaserUrl)} alt="" fill sizes="50vw" />)}
      </div>

      <Introduction
        key={`about-${shown.slug}`}
        spirit={shown}
        met={bonds.has(shown.slug)}
        sentBy={spirits.find(({ slug }) => slug === introduced(shown.slug)?.by)?.name}
        onHi={() => setPicked(shown.slug)}
      />

      <ul ref={row} aria-label="Everyone in town" className="scroll-area absolute inset-x-0 bottom-21 flex items-end overflow-x-auto px-6 pt-6 pb-2">
        {people.map((spirit, index) => (
          <li key={spirit.slug} className={index ? '' : 'ml-auto'}>
            <button type="button" aria-pressed={spirit === shown} aria-label={spirit.name} onClick={() => setPicked(spirit.slug)} className="group flex w-[4.4rem] flex-col items-center gap-1.5">
              <span className={`relative rounded-full transition-transform duration-300 ${spirit === shown ? '-translate-y-1.5 scale-115' : 'opacity-65 group-hover:-translate-y-1 group-hover:opacity-100'}`}>
                <Avatar spirit={spirit} size={52} ring={spirit === shown ? 'var(--color-lit)' : undefined} />
                {bonds.has(spirit.slug) && (
                  <span className="absolute -right-1 -bottom-0.5 grid size-5 place-items-center rounded-full bg-lit text-ink">
                    <MessageSquare aria-hidden className="size-3" strokeWidth={3} />
                  </span>
                )}
              </span>
              <span className={`text-xs font-semibold [text-shadow:0_1px_4px_black] ${spirit === shown ? 'text-lit' : 'text-white/75'}`}>{spirit.name}</span>
            </button>
          </li>
        ))}
        <li className="mr-auto">
          <button type="button" onClick={() => open({ kind: 'maker' })} aria-label="Imagine someone" className="group flex w-[4.4rem] flex-col items-center gap-1.5">
            <span className="grid size-13 place-items-center rounded-full border-2 border-dashed border-white/50 bg-black/40 transition-colors group-hover:border-lit group-hover:text-lit">
              <Plus aria-hidden className="size-6" />
            </span>
            <span className="text-xs font-semibold text-white/75 [text-shadow:0_1px_4px_black]">New</span>
          </button>
        </li>
      </ul>
    </div>
  )
}

function Portrait({ spirit }: { spirit: PublicSpirit }) {
  const here = useWhereabouts(spirit)
  return (
    <>
      {here && <Image src={spotOf(here.place, spirit.name).picture} alt="" fill sizes="100vw" className="scale-105 object-cover blur-[5px]" />}
      <div className="absolute inset-y-0 right-[3vw] w-[40vw] overflow-hidden [mask-image:linear-gradient(to_left,transparent,black_18%,black_62%,transparent)]">
        <Image src={spirit.teaserUrl} unoptimized={isPrivate(spirit.teaserUrl)} alt="" fill sizes="50vw" className="camera-in object-cover object-top" />
      </div>
      <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/60 via-40% to-transparent to-72%" />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/55 via-20% to-transparent to-45%" />
    </>
  )
}

/** Who that is, what they are up to, and a few ways to start. */
function Introduction({ spirit, met, sentBy, onHi }: { spirit: PublicSpirit; met: boolean; sentBy?: string; onHi: () => void }) {
  const here = useWhereabouts(spirit)
  const spark = useSpark()
  const hi = (text?: string) => {
    onHi()
    void spark(spirit.slug, text)
  }
  return (
    <motion.section
      aria-label={`${spirit.name}, ${spirit.age}`}
      className="scroll-area absolute top-0 bottom-46 left-[7vw] flex w-[min(38rem,46vw)] flex-col py-6"
      initial={{ opacity: 0, x: -24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.4 }}
    >
      <div className="my-auto">
        {sentBy && <p className="mb-4 w-fit rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-ink">{sentBy} thinks you’d get on</p>}
        <h2 className="text-[clamp(4rem,8.5vw,9rem)] leading-[0.9] font-bold tracking-tighter">
          {spirit.name}
          <span className="ml-4 align-top text-2xl font-medium tracking-normal text-white/70">{spirit.age}</span>
        </h2>
        <p className="mt-5 text-2xl leading-snug font-medium text-balance">{spirit.tagline}</p>
        {here && (
          <p className="mt-4 flex gap-2 leading-snug text-white/80">
            <MapPin aria-hidden className="mt-0.5 size-5 shrink-0" style={{ color: spirit.accent }} />
            <span>
              <span className="font-semibold text-white">{PLACES[here.place].name}</span>, {here.doing}
            </span>
          </p>
        )}
        <div className="mt-7 flex flex-wrap items-center gap-2.5">
          {met ? (
            <Link href={`/inbox/${spirit.slug}`} className="btn btn-lit min-h-13 rounded-full px-8 text-lg">
              <MessageSquare aria-hidden className="size-5" /> Open chat
            </Link>
          ) : (
            <>
              <button type="button" onClick={() => hi()} aria-label={`Say hi to ${spirit.name}`} className="btn btn-lit min-h-13 rounded-full px-8 text-lg">
                <Hand aria-hidden className="size-5" /> Say hi
              </button>
              {spirit.quickReplies.map((line) => (
                <button key={line} type="button" onClick={() => hi(line)} className="min-h-11 rounded-full border border-white/30 bg-black/40 px-4 text-[0.9375rem] font-semibold backdrop-blur-md transition-colors hover:border-lit hover:text-lit">
                  {line}
                </button>
              ))}
            </>
          )}
        </div>
      </div>
    </motion.section>
  )
}
