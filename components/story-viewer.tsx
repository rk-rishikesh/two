'use client'

import { animate, motion, useMotionValue, type PanInfo, type TapInfo } from 'motion/react'
import { ChevronUp, X } from 'lucide-react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { Dialog } from '@/components/overlays'
import { Avatar } from '@/components/ui/avatar'
import { ReplyBox } from '@/components/ui/reply-box'
import { useBonds, useSpirit, useStories } from '@/lib/client/data'
import { intend } from '@/lib/client/intents'
import { useSpark } from '@/lib/client/spark'
import { markStorySeen } from '@/lib/client/stores'
import { shortAge, useNow } from '@/lib/client/time'
import { DISTRICTS } from '@/lib/districts'
import type { PublicSpirit, StoryFrame } from '@/lib/types'

/** `step` of `steps` is the bar at the top. */
export type Shown = { spirit: PublicSpirit; frame: StoryFrame; step: number; steps: number }

/** What one person posted today. */
export function StoryViewer({ slug, onClose }: { slug: string; onClose: () => void }) {
  const spirit = useSpirit(slug)
  const { framesOf } = useStories()
  // As they were when it opened: one that arrives meanwhile must not move the one on screen.
  const [frames] = useState<Shown[]>(() => (spirit ? framesOf(spirit).map((frame, step, all) => ({ spirit, frame, step, steps: all.length })) : []))
  return <StoryPlayer frames={frames} onClose={onClose} />
}

type PlayerProps = {
  /** May grow at the end while it plays. */
  frames: Shown[]
  /** Names the place in the header, with the person under it. */
  place?: string
  /** What is on screen when there is no frame to show. `more`: go there after the last one, instead of closing. */
  end?: ReactNode
  more?: boolean
  onClose: () => void
}

/** Tap right for the next frame, left for the last one, hold to pause, swipe up to reply. */
export function StoryPlayer({ frames, place, end, more = false, onClose }: PlayerProps) {
  const bonds = useBonds()
  const spark = useSpark()
  const router = useRouter()
  const now = useNow()
  const [at, setAt] = useState(0)
  const [loadedId, setLoadedId] = useState<string | null>(null)
  const [held, setHeld] = useState(false)
  const [replying, setReplying] = useState(false)
  const current = frames[at]
  const running = current !== undefined && loadedId === current.frame.id && !held && !replying

  const go = useCallback(
    (step: 1 | -1) => {
      const to = Math.max(0, at + step)
      if (to < frames.length) setAt(to)
      else if (more) setAt(frames.length)
      else onClose()
    },
    [at, frames.length, more, onClose],
  )

  const progress = useMotionValue(0)
  const frameId = current?.frame.id
  const duration = current?.frame.durationMs ?? 0
  useEffect(() => {
    progress.set(0)
  }, [frameId, progress])
  const onDone = useEffectEvent(() => go(1))
  useEffect(() => {
    if (!running) return
    const play = animate(progress, 1, { duration: ((1 - progress.get()) * duration) / 1000, ease: 'linear', onComplete: () => onDone() })
    return () => play.stop()
  }, [running, frameId, duration, progress])

  useEffect(() => {
    if (frameId) markStorySeen(frameId)
  }, [frameId])

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (replying) return
    if (event.key === 'ArrowRight') go(1)
    if (event.key === 'ArrowLeft') go(-1)
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])

  const surface = useRef<HTMLDivElement>(null)
  const pressed = useRef({ at: 0, x: 0, y: 0, swiped: false })
  if (!current) {
    return end ? (
      <Dialog label={place ?? 'Stories'} onClose={onClose} className="bg-ink">
        {end}
      </Dialog>
    ) : null
  }
  const { spirit, frame, step, steps } = current
  const bonded = bonds.has(spirit.slug)

  /**
   * Heard twice: from the pan, and from where the finger let go. A flick can start and end within
   * one frame, and then there is no pan at all. Whichever comes first answers it.
   */
  const swipe = (offset: { x: number; y: number }) => {
    if (pressed.current.swiped) return
    const down = offset.y > 90
    if ((!down && offset.y > -60) || Math.abs(offset.y) <= Math.abs(offset.x)) return
    pressed.current.swiped = true
    if (down) onClose()
    else setReplying(true)
  }
  const release = (point?: { x: number; y: number }) => {
    setHeld(false)
    const { at: since, x, y } = pressed.current
    if (point) swipe({ x: point.x - x, y: point.y - y })
    if (!point || Date.now() - since > 260 || Math.hypot(point.x - x, point.y - y) > 10) return
    if (replying) return setReplying(false)
    const box = surface.current!.getBoundingClientRect()
    go(point.x - box.left - window.scrollX < box.width / 3 ? -1 : 1)
  }
  const send = (text: string) => {
    onClose()
    if (bonded) {
      intend({ slug: spirit.slug, send: { text, kind: 'text' } })
      router.push(`/inbox/${spirit.slug}`)
    } else {
      void spark(spirit.slug, text)
    }
  }

  return (
    <Dialog label={place ?? `${spirit.name}’s story`} onClose={onClose} className="bg-black">
      <Image
        key={frame.id}
        src={frame.url}
        unoptimized={Boolean(frame.at)}
        alt={`${spirit.name}: ${frame.caption}`}
        fill
        sizes="(max-width: 1023px) 100vw, 460px"
        className="object-cover object-top select-none"
        draggable={false}
        onLoad={() => setLoadedId(frame.id)}
        onError={() => setLoadedId(frame.id)}
      />
      <motion.div
        ref={surface}
        data-testid="story-surface"
        className="absolute inset-0 touch-none"
        onTapStart={(_event: unknown, { point }: TapInfo) => {
          pressed.current = { at: Date.now(), x: point.x, y: point.y, swiped: false }
          setHeld(true)
        }}
        onTap={(_event: unknown, info: TapInfo) => release(info.point)}
        onTapCancel={() => release()}
        onPanEnd={(_event: unknown, { offset }: PanInfo) => swipe(offset)}
      />

      <div className="pointer-events-none absolute inset-0 flex flex-col">
        <header className="pad-top bg-gradient-to-b from-black/70 to-transparent px-4 pb-10">
          <div aria-hidden className="flex gap-1">
            {Array.from({ length: steps }, (_, index) => (
              <span key={index} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/30">
                <motion.span
                  className="block h-full origin-left bg-white"
                  style={{ scaleX: index === step ? progress : index < step ? 1 : 0 }}
                />
              </span>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-3">
            <Avatar spirit={spirit} size={40} />
            <p className="flex-1 leading-tight font-semibold">
              {place ?? spirit.name}
              <span className="block text-xs font-medium text-white/75">{place ? spirit.name : (frame.place ?? DISTRICTS[spirit.district].name)}{frame.at && now ? ` · ${shortAge(frame.at, now)}` : ''}</span>
            </p>
            <button type="button" onClick={onClose} aria-label="Close" className="pointer-events-auto grid size-11 place-items-center rounded-full bg-black/40">
              <X aria-hidden className="size-6" />
            </button>
          </div>
        </header>
        <div className="sr-only">
          <button type="button" onClick={() => go(-1)} className="pointer-events-auto">
            Previous frame
          </button>
          <button type="button" onClick={() => go(1)} className="pointer-events-auto">
            Next frame
          </button>
        </div>

        <div className="flex-1" />
        <p className="caption-strip mb-[12vh]">{frame.caption}</p>

        <footer className="pad-bottom px-4">
          {replying ? (
            <div className="pointer-events-auto">
              {!bonded && <p className="mb-2 text-center text-sm text-white/85">Replying bonds you with {spirit.name}</p>}
              <ReplyBox placeholder={`Reply to ${spirit.name}`} suggestions={spirit.quickReplies} onSend={send} />
            </div>
          ) : (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setReplying(true)}
                className="glass pointer-events-auto flex flex-col items-center rounded-full px-6 pt-1 pb-2 text-sm font-semibold"
              >
                <ChevronUp aria-hidden className="size-5 animate-breathe" />
                Reply
              </button>
            </div>
          )}
        </footer>
      </div>
    </Dialog>
  )
}
