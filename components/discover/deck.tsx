'use client'

import { AnimatePresence } from 'motion/react'
import { Hand, X } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { SpiritCard, type Direction } from '@/components/discover/card'
import { useOverlayOpen, useOverlays } from '@/components/overlays'
import { useBonds, useInbox, useSpirits } from '@/lib/client/data'
import { onIntentCard, takeIntentCard } from '@/lib/client/deck-intent'
import { useSpark } from '@/lib/client/spark'
import { tasteStore } from '@/lib/client/stores'
import { tasteScore } from '@/lib/taste'

export function Deck() {
  const spirits = useSpirits()
  const bonds = useBonds()
  const spark = useSpark()
  const taste = tasteStore.use()
  // Null while the age gate or onboarding is still up.
  const covered = useOverlayOpen() || taste === null
  const { introductions } = useInbox()

  /** How often each card has gone round. Lower comes first, so a pass means "later", not "never". */
  const [rounds, setRounds] = useState<Record<string, number>>({})
  const [leaving, setLeaving] = useState<Direction>('left')
  const [ready, setReady] = useState(false)
  const root = useRef<HTMLDivElement>(null)

  const queue = useMemo(() => {
    // Someone a friend told them about comes before anyone who only sounds right.
    const introduced = (slug: string) => introductions.some((one) => one.slug === slug)
    return (
      spirits
        .filter((spirit) => !bonds.has(spirit.slug))
        .map((spirit, index) => ({ spirit, round: rounds[spirit.slug] ?? 0, index }))
        .sort((a, b) => a.round - b.round || Number(introduced(b.spirit.slug)) - Number(introduced(a.spirit.slug)) || tasteScore(b.spirit, taste) - tasteScore(a.spirit, taste) || a.index - b.index)
    )
  }, [spirits, bonds, rounds, taste, introductions])
  const top = queue[0]?.spirit
  const nameOf = (slug?: string) => spirits.find((spirit) => spirit.slug === slug)?.name

  const swipe = useCallback(
    (slug: string, direction: Direction, text?: string) => {
      setLeaving(direction)
      if (direction === 'right') {
        void spark(slug, text)
      } else {
        // One past the highest round in play puts it at the very back.
        setRounds((current) => ({ ...current, [slug]: Math.max(0, ...Object.values(current)) + 1 }))
      }
    },
    [spark],
  )

  useEffect(() => {
    // The map can ask for a particular card to be on top.
    const bring = () => {
      const slug = takeIntentCard()
      if (slug) setRounds((current) => ({ ...current, [slug]: Math.min(0, ...Object.values(current)) - 1 }))
    }
    bring()
    return onIntentCard(bring)
  }, [])

  useEffect(() => {
    const frame = requestAnimationFrame(() => setReady(true))
    return () => cancelAnimationFrame(frame)
  }, [])

  const slug = top?.slug
  useEffect(() => {
    if (!slug || covered) return
    const onKey = (event: KeyboardEvent) => {
      if (!root.current?.offsetParent || event.target !== document.body || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === 'ArrowLeft') swipe(slug, 'left')
      if (event.key === 'ArrowRight') swipe(slug, 'right')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [slug, covered, swipe])

  return (
    <div ref={root} className="deck absolute inset-0 lg:hidden transition-opacity duration-200" data-ready={ready || undefined}>
      <h1 className="sr-only">People</h1>
      <AnimatePresence custom={leaving} initial={false}>
        {queue
          .slice(0, 2)
          .reverse()
          .map(({ spirit, round }) => (
            <SpiritCard
              // A passed card comes back as a new one, so the old one can still fly off.
              key={`${spirit.slug}-${round}`}
              spirit={spirit}
              isTop={spirit === top}
              sentBy={nameOf(introductions.find((one) => one.slug === spirit.slug)?.by)}
              onSwipe={(direction, text) => swipe(spirit.slug, direction, text)}
            />
          ))}
      </AnimatePresence>

      {top ? (
        <div className="absolute inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 flex items-center gap-3 px-5 pb-4">
          <button
            type="button"
            onClick={() => swipe(top.slug, 'left')}
            aria-label={`Pass on ${top.name}`}
            className="btn glass size-14 shrink-0 p-0"
          >
            <X aria-hidden className="size-6" strokeWidth={2.4} />
          </button>
          <button
            type="button"
            onClick={() => swipe(top.slug, 'right')}
            aria-label={`Say hi to ${top.name}`}
            className={`btn h-14 flex-1 text-lg btn-plain`}
          >
            <Hand aria-hidden className="size-5" strokeWidth={2.4} />
            Say hi
          </button>
        </div>
      ) : (
        <AllLit />
      )}
    </div>
  )
}

function AllLit() {
  const { open } = useOverlays()
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center px-9 pb-20 text-center">
      <p className="text-3xl leading-tight font-bold">That’s everyone</p>
      <p className="mt-5 text-balance text-muted">You’ve met everyone in town. They’re waiting on you now.</p>
      <Link href="/inbox" className="btn btn-plain mt-7">
        Open your chats
      </Link>
      <button type="button" onClick={() => open({ kind: 'maker' })} className="btn mt-1 text-muted">
        Bring someone new
      </button>
    </div>
  )
}
