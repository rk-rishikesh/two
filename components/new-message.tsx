'use client'

import { AnimatePresence, motion } from 'motion/react'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { useInbox, useSpirit } from '@/lib/client/data'
import type { InboxRow } from '@/lib/types'

const SHOWN_MS = 6000

/** Slides in when someone writes while you are elsewhere in the app. */
export function NewMessage() {
  const { rows } = useInbox()
  const pathname = usePathname()
  const known = useRef<Map<string, string> | null>(null)
  const [row, setRow] = useState<InboxRow | null>(null)

  const compare = useEffectEvent((next: InboxRow[]) => {
    const before = known.current
    known.current = new Map(next.map((item) => [item.slug, item.at]))
    // The first look only learns what is there. Someone you just met has their own screen.
    const news = before && next.find((item) => item.status === 'new-chat' && before.has(item.slug) && item.at > before.get(item.slug)!)
    if (news && !pathname.startsWith('/inbox')) setRow(news)
  })
  useEffect(() => {
    if (rows) compare(rows)
  }, [rows])
  useEffect(() => {
    if (!row) return
    const timer = setTimeout(() => setRow(null), SHOWN_MS)
    return () => clearTimeout(timer)
  }, [row])

  const shown = row && !pathname.startsWith('/inbox') ? row : null
  return (
    <div aria-live="polite" className="pointer-events-none absolute inset-x-3 top-[calc(env(safe-area-inset-top)+0.75rem)] z-40">
      <AnimatePresence>{shown && <Banner key={`${shown.slug}${shown.at}`} row={shown} onDone={() => setRow(null)} />}</AnimatePresence>
    </div>
  )
}

function Banner({ row, onDone }: { row: InboxRow; onDone: () => void }) {
  const spirit = useSpirit(row.slug)
  const router = useRouter()
  if (!spirit) return null
  return (
    <motion.button
      type="button"
      data-testid="new-message"
      onClick={() => {
        onDone()
        router.push(`/inbox/${row.slug}`)
      }}
      initial={{ y: -90, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: -60, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
      className="pointer-events-auto flex w-full items-center gap-3 rounded-2xl border border-line bg-card/95 p-3 text-left shadow-xl backdrop-blur-xl"
    >
      <Avatar spirit={spirit} size={44} />
      <span className="min-w-0 flex-1">
        <span className="block leading-tight font-bold">{spirit.name}</span>
        <span className="mt-0.5 line-clamp-2 text-[0.9375rem] leading-snug text-white/80">{row.preview ?? 'Sent you a message'}</span>
      </span>
    </motion.button>
  )
}
