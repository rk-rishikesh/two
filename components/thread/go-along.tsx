'use client'

import { ChevronRight, Footprints } from 'lucide-react'
import { motion } from 'motion/react'
import Image from 'next/image'
import { useOverlays } from '@/components/overlays'
import { spotOf, type SpotId } from '@/lib/scene'
import type { ChatFormat, PublicSpirit } from '@/lib/types'

/** Where their words start, so it reads as part of what they just said. */
const EDGE: Record<ChatFormat, string> = { MESSENGER: 'ml-3', CARDS: 'ml-5' }

/** Under "come along, then", and whenever they are about to do something together. That is not a chat. */
export function GoAlong({ spirit, place, here, what }: { spirit: PublicSpirit; /** Where the chat says they are off to, if it does. */ place: SpotId | null; /** They are there already. */ here: boolean; /** "Help Cass out of the jacket" */ what?: string | null }) {
  const { open } = useOverlays()
  const label = here ? (what ?? 'See what happens') : `Go with ${spirit.name}`
  const spot = place && spotOf(place, spirit.name)
  return (
    <motion.button
      type="button"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      onClick={() => open({ kind: 'table', seat: { with: spirit.slug } })}
      aria-label={label}
      className={`mt-1.5 mr-[50px] flex w-[calc(100%-100px)] max-w-72 items-center gap-3 rounded-[20px] bg-black/70 backdrop-blur-md p-2 pr-3 text-left ${EDGE[spirit.format]}`}
    >
      <span className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-[14px] bg-ink">
        {spot ? <Image src={spot.picture} alt="" fill sizes="56px" className="object-cover" /> : <Footprints aria-hidden className="size-6 text-muted" />}
      </span>
      <span className="min-w-0 flex-1 leading-snug">
        <span className="block font-bold">{label}</span>
        <span className="block truncate text-sm text-muted">{spot?.name ?? 'Step into the scene'}</span>
      </span>
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-lit text-ink">
        <ChevronRight aria-hidden className="size-5" strokeWidth={2.6} />
      </span>
    </motion.button>
  )
}
