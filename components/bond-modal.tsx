'use client'

import { motion } from 'motion/react'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { Dialog } from '@/components/overlays'
import { Scenery } from '@/components/ui/scenery'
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
      <Scenery src={spirit.teaserUrl} />
      <motion.div
        className="pad-top pad-bottom absolute inset-0 flex flex-col justify-end px-6 [text-shadow:0_1px_10px_rgb(0_0_0/0.7)]"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1 }}
      >
        <h2 className="text-[2.75rem] leading-[1.02] font-bold tracking-tight text-balance">{title}</h2>
        <p className="mt-3 text-lg leading-snug text-balance">
          {spirit.name} {line}
        </p>

        <div className="mt-6 w-full space-y-2.5">
          <button type="button" onClick={follow} disabled={!row} className="btn btn-lit w-full text-lg">
            {go}
          </button>
          <button type="button" onClick={onClose} className="btn btn-quiet w-full">
            Not now
          </button>
        </div>
      </motion.div>
    </Dialog>
  )
}
