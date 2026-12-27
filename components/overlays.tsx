'use client'

import { AnimatePresence, motion } from 'motion/react'
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Dossier } from '@/components/murmur/dossier'
import { Thread } from '@/components/murmur/thread'
import { Watching } from '@/components/murmur/watching'
import { BondModal } from '@/components/bond-modal'
import { CheckoutSheet } from '@/components/checkout-sheet'
import { Maker } from '@/components/maker/maker'
import { Blackjack } from '@/components/night/blackjack'
import { Roulette } from '@/components/night/roulette'
import { SnapViewer } from '@/components/snap-viewer'
import { PlaceStories } from '@/components/place-stories'
import { Case } from '@/components/town/case'
import { Storyline } from '@/components/town/plot'
import { Overheard } from '@/components/town/overheard'
import { Thinking } from '@/components/town/thinking'
import { Table, type Seat } from '@/components/town/table'
import { StoryViewer } from '@/components/story-viewer'
import type { PlaceId } from '@/lib/town'
import type { SnapDto } from '@/lib/types'

/**
 * Everything that covers the app. They stack (checkout over a chat), stay inside the
 * frame, and make whatever is underneath inert, which is also what keeps focus inside them.
 */
export type Overlay =
  | { kind: 'snaps'; snaps: SnapDto[] }
  | { kind: 'story'; slug: string }
  /** What is going on at one place on the map. */
  | { kind: 'place'; place: PlaceId }
  /** Something two residents said to each other. */
  | { kind: 'scene'; id: string }
  /** Sitting down with them. */
  | { kind: 'table'; seat: Seat }
  /** A story that runs for days, and its chapters. */
  | { kind: 'plot'; id: string }
  /** Something on Murmur, and all that was said to it. */
  | { kind: 'post'; id: string }
  | { kind: 'watching' }
  /** Everything there is to know about one resident. */
  | { kind: 'dossier'; slug: string }
  /** The Weekly Case. */
  | { kind: 'case' }
  /** Which model thought up what, and what it cost. */
  | { kind: 'thinking' }
  /** A table at the Lucky Moth. */
  | { kind: 'casino'; game: 'blackjack' | 'roulette' }
  | { kind: 'bond'; slug: string }
  /** With `slug`: someone already made, or on the way. */
  | { kind: 'maker'; slug?: string }
  | { kind: 'checkout'; needed?: number }

type Api = { open: (overlay: Overlay) => void; /** Puts everything away, for when they go somewhere else. */ clear: () => void; toast: (message: string) => void }
type Stacked = { id: number; overlay: Overlay }

const OverlayApi = createContext<Api | null>(null)
const OverlayCount = createContext(0)

export function useOverlays(): Api {
  const api = use(OverlayApi)
  if (!api) throw new Error('useOverlays needs an OverlayProvider above it')
  return api
}
export const useOverlayOpen = () => use(OverlayCount) > 0

let nextId = 1
const keyOf = (overlay: Overlay) => (overlay.kind === 'plot' || overlay.kind === 'post' ? overlay.id : overlay.kind === 'dossier' ? overlay.slug : null)

export function OverlayProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<Stacked[]>([])
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null)

  const close = useCallback((id: number) => setStack((current) => current.filter((item) => item.id !== id)), [])
  const api = useMemo<Api>(
    () => ({
      open: (overlay) =>
        setStack((current) => {
          // These lead to each other. Going back to one that is open already puts away what came after it.
          const key = keyOf(overlay)
          const open = key ? current.findIndex((item) => keyOf(item.overlay) === key) : -1
          return open < 0 ? [...current, { id: nextId++, overlay }] : current.slice(0, open + 1)
        }),
      clear: () => setStack([]),
      toast: (message) => setToast({ id: nextId++, message }),
    }),
    [],
  )

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 3200)
    return () => clearTimeout(timer)
  }, [toast])

  return (
    <OverlayApi value={api}>
      <OverlayCount value={stack.length}>
        {children}
        <AnimatePresence>
          {stack.map(({ id, overlay }, index) => (
            <Layer key={id} buried={index < stack.length - 1}>
              <Content overlay={overlay} onClose={() => close(id)} />
            </Layer>
          ))}
        </AnimatePresence>
        <div role="status" aria-live="polite" className="pointer-events-none absolute inset-x-0 bottom-28 z-[90] flex justify-center px-6 lg:bottom-8">
          <AnimatePresence mode="wait">
            {toast && (
              <motion.p
                key={toast.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 6 }}
                className="glass rounded-full px-4 py-2.5 text-center text-sm font-medium text-balance"
              >
                {toast.message}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
      </OverlayCount>
    </OverlayApi>
  )
}

function Layer({ buried, children }: { buried: boolean; children: ReactNode }) {
  return (
    <motion.div className="absolute inset-0 z-50" inert={buried} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
      {children}
    </motion.div>
  )
}

function Content({ overlay, onClose }: { overlay: Overlay; onClose: () => void }) {
  switch (overlay.kind) {
    case 'snaps':
      return <SnapViewer snaps={overlay.snaps} onClose={onClose} />
    case 'story':
      return <StoryViewer slug={overlay.slug} onClose={onClose} />
    case 'place':
      return <PlaceStories place={overlay.place} onClose={onClose} />
    case 'scene':
      return <Overheard id={overlay.id} onClose={onClose} />
    case 'table':
      return <Table seat={overlay.seat} onClose={onClose} />
    case 'plot':
      return <Storyline id={overlay.id} onClose={onClose} />
    case 'post':
      return <Thread id={overlay.id} onClose={onClose} />
    case 'watching':
      return <Watching onClose={onClose} />
    case 'dossier':
      return <Dossier slug={overlay.slug} onClose={onClose} />
    case 'case':
      return <Case onClose={onClose} />
    case 'thinking':
      return <Thinking onClose={onClose} />
    case 'casino':
      return overlay.game === 'blackjack' ? <Blackjack onClose={onClose} /> : <Roulette onClose={onClose} />
    case 'bond':
      return <BondModal slug={overlay.slug} onClose={onClose} />
    case 'maker':
      return <Maker slug={overlay.slug} onClose={onClose} />
    case 'checkout':
      return <CheckoutSheet needed={overlay.needed} onClose={onClose} />
  }
}

type Watcher = EventTarget & { destroy: () => void; onclose: (() => void) | null }

/** Focus, Esc and the Android back gesture for anything modal. */
export function Dialog({ label, onClose, className, size = 'phone', children }: { label: string; onClose: () => void; className?: string; /** On a desktop: a panel on the right, or the whole window. On a phone it is always the whole screen. */ size?: 'phone' | 'full'; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null)
  const latestClose = useRef(onClose)
  useEffect(() => {
    latestClose.current = onClose
  })

  useEffect(() => {
    const before = document.activeElement
    panel.current?.focus({ preventScroll: true })
    return () => {
      if (before instanceof HTMLElement && before.isConnected) requestAnimationFrame(() => before.focus({ preventScroll: true }))
    }
  }, [])

  useEffect(() => {
    // CloseWatcher is how Android's back gesture reaches a web page. It handles Esc as well.
    const Native = (window as unknown as { CloseWatcher?: new () => Watcher }).CloseWatcher
    if (Native) {
      const watcher = new Native()
      watcher.onclose = () => latestClose.current()
      return () => {
        watcher.onclose = null
        watcher.destroy()
      }
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !panel.current?.closest('[inert]')) latestClose.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <>
      {size !== 'full' && <div aria-hidden className="backdrop" onClick={onClose} />}
      <div ref={panel} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} className={`dialog dialog-${size} ${className ?? ''}`}>
        {children}
      </div>
    </>
  )
}

/** A panel that slides up from the bottom, or in the bottom right corner on a desktop. Tapping beside it closes it. */
export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog label={label} onClose={onClose} size="full">
      <motion.button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 bg-black/65"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
      />
      <motion.div
        className="sheet scroll-area pad-bottom absolute inset-x-0 bottom-0 max-h-[88%] rounded-t-2xl border-t border-line bg-card px-5 pt-3"
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', stiffness: 380, damping: 38 }}
      >
        <div aria-hidden className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20 lg:invisible lg:mb-1" />
        {children}
      </motion.div>
    </Dialog>
  )
}
