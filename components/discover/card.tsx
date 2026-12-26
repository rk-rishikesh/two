'use client'

import { motion, useMotionValue, useTransform, type PanInfo, type Variants } from 'motion/react'
import Image from 'next/image'
import { isPrivate } from '@/components/ui/avatar'
import { VoicePreview } from '@/components/discover/voice-preview'
import { ORIGINS } from '@/lib/origins'
import { VOICE_OUTSIDE_CHATS } from '@/lib/voices'
import { DISTRICTS } from '@/lib/districts'
import type { PublicSpirit } from '@/lib/types'

export type Direction = 'left' | 'right'

const COMMIT_PX = 105
const COMMIT_SPEED = 520

const variants: Variants = {
  under: { scale: 0.95, y: 14 },
  top: { scale: 1, y: 0, transition: { type: 'spring', stiffness: 320, damping: 30 } },
  gone: (direction: Direction) => ({
    x: direction === 'right' ? 560 : -560,
    rotate: direction === 'right' ? 16 : -16,
    opacity: 0,
    transition: { duration: 0.32, ease: [0.3, 0, 0.7, 1] },
  }),
}

/** One full-bleed teaser. Dragging right turns its lights up. Dragging left turns them out. */
export function SpiritCard({
  spirit,
  isTop,
  sentBy,
  onSwipe,
}: {
  spirit: PublicSpirit
  isTop: boolean
  /** The friend who said they should meet. */
  sentBy?: string
  onSwipe: (direction: Direction, text?: string) => void
}) {
  const x = useMotionValue(0)
  const rotate = useTransform(x, [-320, 320], [-11, 11])
  const lit = useTransform(x, [18, 130], [0, 1])
  const out = useTransform(x, [-150, -18], [0.86, 0])
  const outWord = useTransform(x, [-130, -40], [1, 0])
  const district = DISTRICTS[spirit.district]

  const onDragEnd = (_event: unknown, { offset, velocity }: PanInfo) => {
    if (offset.x > COMMIT_PX || (offset.x > 30 && velocity.x > COMMIT_SPEED)) onSwipe('right')
    else if (offset.x < -COMMIT_PX || (offset.x < -30 && velocity.x < -COMMIT_SPEED)) onSwipe('left')
  }

  return (
    <motion.article
      aria-label={`${spirit.name}, ${spirit.age}`}
      inert={!isTop}
      variants={variants}
      initial="under"
      animate={isTop ? 'top' : 'under'}
      exit="gone"
      drag={isTop ? 'x' : false}
      dragSnapToOrigin
      dragElastic={0.9}
      dragConstraints={{ left: 0, right: 0 }}
      onDragEnd={onDragEnd}
      style={{ x, rotate, touchAction: 'pan-y', transformOrigin: '50% 90%' }}
      className="absolute inset-0 overflow-hidden bg-card select-none"
    >
      <Image
        src={spirit.teaserUrl}
        unoptimized={isPrivate(spirit.teaserUrl)}
        alt=""
        fill
        loading="eager"
        fetchPriority={isTop ? 'high' : 'auto'}
        sizes="(max-width: 430px) 100vw, 430px"
        draggable={false}
        className="pointer-events-none object-cover object-top"
      />
      <div aria-hidden className="absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-black/70 to-transparent" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black via-black/70 to-transparent" />

      <div className="pad-top relative flex h-full flex-col">
        <header className="flex items-start justify-between gap-4 px-5">
          <p className="neon font-tube text-[1.75rem] leading-none font-bold" style={{ '--glow': district.color } as React.CSSProperties}>
            {district.name}
          </p>
          {sentBy ? <span className="rounded-full bg-white px-3.5 py-2.5 text-sm font-semibold text-ink">{sentBy} thinks you’d get on</span> : spirit.origin !== 'TOWN' ? <span className="glass rounded-full px-3.5 py-2.5 text-sm font-semibold">{ORIGINS[spirit.origin]}</span> : VOICE_OUTSIDE_CHATS && <VoicePreview spirit={spirit} />}
        </header>

        <div className="flex-1" />

        <p className="caption-strip">{spirit.caption}</p>

        <div className="px-5 pt-4 pb-[calc(9.5rem+env(safe-area-inset-bottom))]">
          <h2 className="font-sign text-[2.75rem] leading-none font-bold">
            {spirit.name} <span className="font-medium text-white/75">{spirit.age}</span>
          </h2>
          <p className="mt-1.5 text-[0.9375rem] leading-snug text-white/85">{spirit.tagline}</p>
          <ul className="mt-2.5 flex flex-wrap gap-1.5" aria-label="Vibe">
            {spirit.vibeTags.map((tag) => (
              <li key={tag} className="rounded-full bg-white/12 px-2.5 py-1 text-[0.8125rem] text-white/90">
                {tag}
              </li>
            ))}
          </ul>
          <div className="mt-3.5 flex flex-wrap gap-2" role="group" aria-label={`Say hi to ${spirit.name} with a line`}>
            {spirit.quickReplies.map((line) => (
              <button
                key={line}
                type="button"
                onClick={() => onSwipe('right', line)}
                className="min-h-9 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-transform active:scale-95"
                style={{ borderColor: spirit.accent, color: '#fff', background: `color-mix(in srgb, ${spirit.accent} 22%, rgb(0 0 0 / 0.45))` }}
              >
                {line}
              </button>
            ))}
          </div>
        </div>
      </div>

      <motion.div
        aria-hidden
        style={{ opacity: lit, boxShadow: `inset 0 0 90px 12px ${spirit.accentAlt}, inset 0 0 0 3px ${spirit.accent}` }}
        className="pointer-events-none absolute inset-0 grid place-items-center"
      >
        <span className="neon font-tube text-8xl font-bold" style={{ '--glow': spirit.accentAlt } as React.CSSProperties}>
          HELLO
        </span>
      </motion.div>
      <motion.div aria-hidden style={{ opacity: out }} className="pointer-events-none absolute inset-0 bg-black" />
      <motion.span
        aria-hidden
        style={{ opacity: outWord }}
        className="pointer-events-none absolute inset-0 grid place-items-center font-tube text-8xl font-bold text-white/35"
      >
        PASS
      </motion.span>
    </motion.article>
  )
}
