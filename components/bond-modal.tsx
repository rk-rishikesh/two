'use client'

import { motion } from 'motion/react'
import { UserRound } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { Dialog } from '@/components/overlays'
import { Avatar } from '@/components/ui/avatar'
import { useBonds, useInbox, useSpirit } from '@/lib/client/data'
import type { ChatFormat } from '@/lib/types'

const WAITING: Record<ChatFormat, { line: string; go: string }> = {
  MESSENGER: { line: 'already texted you.', go: 'Open chat' },
  CARDS: { line: 'drew a card for you. It’s face down on the table.', go: 'Turn it over' },
}

/** Saying hi always lands, and the first message is already waiting when this opens. */
export function BondModal({ slug, onClose }: { slug: string; onClose: () => void }) {
  const spirit = useSpirit(slug)
  const { rows } = useInbox()
  const router = useRouter()
  const row = rows?.find((item) => item.slug === slug)

  // The spark was undone because the server refused it.
  const stillBonded = useBonds().has(slug)
  useEffect(() => {
    if (!stillBonded) onClose()
  }, [stillBonded, onClose])

  if (!spirit) return null
  const { line, go } = WAITING[spirit.format]
  const title = `You’ve met ${spirit.name}`
  const follow = () => {
    onClose()
    router.push(`/inbox/${slug}`)
  }

  return (
    <Dialog label={title} onClose={onClose}>
      <motion.div
        className="pad-top pad-bottom absolute inset-0 flex flex-col items-center justify-center px-7 text-center"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.18 }}
        style={{
          background: `radial-gradient(70% 42% at 26% 42%, color-mix(in srgb, ${spirit.accentAlt} 42%, transparent), transparent), radial-gradient(70% 42% at 76% 42%, color-mix(in srgb, ${spirit.accent} 42%, transparent), transparent), rgb(5 5 6 / 0.93)`,
        }}
      >
        <h2 className="neon animate-flicker font-tube text-[4.75rem] leading-[0.86] font-bold" style={{ '--glow': spirit.accentAlt } as React.CSSProperties}>
          YOU’VE
          <br />
          MET
        </h2>

        <div className="relative mt-10 flex items-center">
          <motion.span
            initial={{ x: -90, opacity: 0 }}
            animate={{ x: 10, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 20, delay: 0.15 }}
            className="grid size-28 place-items-center rounded-full bg-raised"
            style={{ boxShadow: `0 0 0 3px ${spirit.accentAlt}, 0 0 44px ${spirit.accentAlt}` }}
          >
            <UserRound aria-hidden className="size-14" style={{ color: spirit.accentAlt }} strokeWidth={1.6} />
            <span className="sr-only">You</span>
          </motion.span>
          <motion.span
            initial={{ x: 90, opacity: 0 }}
            animate={{ x: -10, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 20, delay: 0.15 }}
            className="rounded-full"
            style={{ boxShadow: `0 0 0 3px ${spirit.accent}, 0 0 44px ${spirit.accent}` }}
          >
            <Avatar spirit={spirit} size={112} />
          </motion.span>
        </div>

        <p className="mt-9 max-w-[18rem] text-lg leading-snug text-balance">
          {spirit.name} {line}
        </p>

        <div className="mt-8 w-full space-y-2.5">
          <button type="button" onClick={follow} disabled={!row} className="btn btn-lit w-full text-lg">
            {go}
          </button>
          <button type="button" onClick={onClose} className="btn btn-quiet w-full">
            Keep Browsing
          </button>
        </div>
      </motion.div>
    </Dialog>
  )
}
