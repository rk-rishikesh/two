'use client'

import { animate, motion, useMotionValue, useMotionValueEvent, type PanInfo, type TapInfo } from 'motion/react'
import { ChevronUp, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { useSWRConfig } from 'swr'
import { Dialog, useOverlays } from '@/components/overlays'
import { Avatar } from '@/components/ui/avatar'
import { post } from '@/lib/client/api'
import { INBOX, threadKey, useSpirit } from '@/lib/client/data'
import { intend } from '@/lib/client/intents'
import type { SnapDto } from '@/lib/types'

/** Plays a queue of snaps, oldest first. Reopening one from a thread is a queue of one. */
export function SnapViewer({ snaps, onClose }: { snaps: SnapDto[]; onClose: () => void }) {
  const [index, setIndex] = useState(0)
  const { mutate } = useSWRConfig()
  const snap = snaps[index]
  const slug = snap?.slug

  // Whatever changed in here (opened) shows up behind it on close.
  useEffect(
    () => () => {
      void mutate(INBOX)
      if (slug) void mutate(threadKey(slug))
    },
    [mutate, slug],
  )

  const next = useCallback(() => {
    if (index + 1 < snaps.length) setIndex(index + 1)
    else onClose()
  }, [index, snaps.length, onClose])

  if (!snap) return null
  return (
    <Dialog label="Snap" onClose={onClose} className="bg-black">
      <SnapFrame key={snap.messageId} snap={snap} position={snaps.length > 1 ? `${index + 1} of ${snaps.length}` : null} onNext={next} onClose={onClose} />
    </Dialog>
  )
}

function SnapFrame({ snap, position, onNext, onClose }: { snap: SnapDto; position: string | null; onNext: () => void; onClose: () => void }) {
  const spirit = useSpirit(snap.slug)
  const router = useRouter()
  const { toast } = useOverlays()
  const { mutate } = useSWRConfig()

  const { mediaUrl } = snap
  const [loaded, setLoaded] = useState(false)
  const [held, setHeld] = useState(false)
  /** Looking again at something they own. Nothing to count down to. */
  const kept = snap.saved && snap.opened
  const running = loaded && !held && !kept

  const left = useMotionValue(1)
  const [seconds, setSeconds] = useState(Math.ceil(snap.durationMs / 1000))
  useMotionValueEvent(left, 'change', (value) => setSeconds(Math.ceil((value * snap.durationMs) / 1000)))

  const onTimeUp = useEffectEvent(onNext)
  useEffect(() => {
    if (!running) return
    const countdown = animate(left, 0, { duration: (left.get() * snap.durationMs) / 1000, ease: 'linear', onComplete: () => onTimeUp() })
    return () => countdown.stop()
  }, [running, left, snap.durationMs])

  // Seen once it is actually on screen: not before.
  const reported = useRef(false)
  useEffect(() => {
    if (reported.current || snap.opened || !loaded) return
    reported.current = true
    post(`/api/messages/${snap.messageId}/open`).then(
      () => mutate(INBOX),
      () => {},
    )
  }, [loaded, snap.messageId, snap.opened, mutate])

  const reply = () => {
    onClose()
    intend({ slug: snap.slug })
    router.push(`/inbox/${snap.slug}`)
  }

  // A press holds the picture still. A quick one moves on. A drag down closes, a drag up replies.
  const pressed = useRef({ at: 0, x: 0, y: 0, swiped: false })
  const press = ({ x, y }: { x: number; y: number }) => {
    pressed.current = { at: Date.now(), x, y, swiped: false }
    setHeld(true)
  }
  /**
   * Heard twice: from the pan, and from where the finger let go. A flick can start and end within
   * one frame, and then there is no pan at all. Whichever comes first answers it.
   */
  const swipe = (offset: { x: number; y: number }) => {
    if (pressed.current.swiped) return
    const down = offset.y > 90
    if ((!down && offset.y > -70) || Math.abs(offset.y) <= Math.abs(offset.x)) return
    pressed.current.swiped = true
    if (down) onClose()
    else reply()
  }
  const release = (point?: { x: number; y: number }) => {
    setHeld(false)
    const { at, x, y } = pressed.current
    if (point) swipe({ x: point.x - x, y: point.y - y })
    if (point && Date.now() - at < 260 && Math.hypot(point.x - x, point.y - y) <= 10) onNext()
  }

  if (!spirit) return null
  return (
    <>
      <div className="absolute inset-0 overflow-hidden">
        {snap.blurredUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- a few hundred bytes, already blurred on the server
          <img src={snap.blurredUrl} alt="" className="absolute inset-0 size-full scale-110 object-cover" style={{ filter: 'blur(24px)' }} />
        )}
        {mediaUrl && (
          <motion.img
            src={mediaUrl}
            alt={`Snap from ${spirit.name}: ${snap.caption}`}
            draggable={false}
            onLoad={() => setLoaded(true)}
            onError={() => {
              toast('That snap is gone.')
              onNext()
            }}
            initial={{ opacity: 0, filter: 'blur(24px)' }}
            animate={loaded ? { opacity: 1, filter: 'blur(0px)' } : undefined}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="absolute inset-0 size-full object-cover select-none"
          />
        )}
      </div>

      <motion.div
        data-testid="snap-surface"
        className="absolute inset-0 touch-none"
        onTapStart={(_event: unknown, { point }: TapInfo) => press(point)}
        onTap={(_event: unknown, { point }: TapInfo) => release(point)}
        onTapCancel={() => release()}
        onPanEnd={(_event: unknown, { offset }: PanInfo) => swipe(offset)}
      />

      <div className="pointer-events-none absolute inset-0 flex flex-col">
        <header className="pad-top flex items-center gap-3 bg-gradient-to-b from-black/65 to-transparent px-4 pb-8">
          <Avatar spirit={spirit} size={40} />
          <p className="min-w-0 flex-1 leading-tight font-semibold">
            {spirit.name}
            {position && <span className="block text-xs font-medium text-white/75">{position}</span>}
          </p>
          {!kept && <Countdown left={left} seconds={seconds} />}
          <button type="button" onClick={onClose} aria-label="Close" className="pointer-events-auto grid size-11 place-items-center rounded-full bg-black/40">
            <X aria-hidden className="size-6" />
          </button>
        </header>

        <div className="flex-1" />

        <p className="caption-strip mb-[14vh]">{snap.caption}</p>

        <footer className="pad-bottom flex justify-center">
          <button type="button" onClick={reply} className="glass pointer-events-auto flex flex-col items-center rounded-full px-6 pt-1 pb-2 text-sm font-semibold">
            <ChevronUp aria-hidden className="size-5 animate-breathe" />
            Swipe up to reply
          </button>
        </footer>
      </div>
    </>
  )
}

function Countdown({ left, seconds }: { left: ReturnType<typeof useMotionValue<number>>; seconds: number }) {
  return (
    <span role="timer" aria-label={`${seconds} seconds left`} className="relative grid size-10 place-items-center" data-testid="countdown">
      <svg aria-hidden viewBox="0 0 40 40" className="absolute inset-0 -rotate-90">
        <circle cx="20" cy="20" r="17" fill="rgb(0 0 0 / 0.4)" stroke="rgb(255 255 255 / 0.25)" strokeWidth="3" />
        <motion.circle cx="20" cy="20" r="17" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" style={{ pathLength: left }} />
      </svg>
      <span aria-hidden className="relative text-sm font-bold tabular-nums">
        {seconds}
      </span>
    </span>
  )
}
