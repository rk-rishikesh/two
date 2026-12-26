'use client'

import { X } from 'lucide-react'
import { motion } from 'motion/react'
import Image from 'next/image'
import type { ReactNode } from 'react'
import { Dialog } from '@/components/overlays'
import { isPrivate } from '@/components/ui/avatar'
import type { PublicSpirit } from '@/lib/types'

/** Something to read, lying on a table in town. Pressing the table puts it back. */
export function Desk({ label, wide, still, onClose, children }: { label: string; wide?: boolean; /** Already lying there, for when it opens somewhere further down. */ still?: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog label={label} onClose={onClose} size="full" className="overflow-clip bg-ink">
      <Image src="/media/town/table.webp" alt="" fill loading="eager" sizes="100vw" className="object-cover object-left-top" />
      <div className="scroll-area absolute inset-0">
        <div className="relative px-2 pt-[calc(env(safe-area-inset-top)+4.5rem)] pb-[calc(env(safe-area-inset-bottom)+2rem)] lg:px-28 lg:pt-14 lg:pb-20">
          <div aria-hidden onClick={onClose} className="absolute inset-0" />
          <motion.div
            className={`relative mx-auto ${wide ? 'max-w-[68rem]' : 'max-w-3xl'}`}
            initial={still ? false : { y: 500, rotate: -7, opacity: 0 }}
            animate={{ y: 0, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 210, damping: 26 }}
          >
            {children}
          </motion.div>
        </div>
      </div>
      <PutAway onClose={onClose} />
    </Dialog>
  )
}

function PutAway({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" onClick={onClose} aria-label="Close" className="glass absolute top-[calc(env(safe-area-inset-top)+0.75rem)] right-3 z-10 grid size-11 place-items-center rounded-full lg:top-5 lg:right-5 lg:size-12">
      <X aria-hidden className="size-6" />
    </button>
  )
}

/** A photo with a white edge. Its size and tilt come from the caller. */
export function Snapshot({ spirit, className = '' }: { spirit: PublicSpirit; className?: string }) {
  return (
    <span className={`block shrink-0 bg-[#fbf8f0] p-1 pb-3 shadow-[0_3px_9px_rgb(30_15_0/0.45)] ${className}`}>
      <span className="relative block aspect-square overflow-hidden bg-[#cfc4ad]">
        <Image src={spirit.teaserUrl} unoptimized={isPrivate(spirit.teaserUrl)} alt="" fill sizes="120px" className="object-cover object-[50%_18%]" />
      </span>
    </span>
  )
}
