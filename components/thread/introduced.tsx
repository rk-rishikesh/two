'use client'

import { motion } from 'motion/react'
import { Avatar } from '@/components/ui/avatar'
import { useBonds, useSpirit, useTown } from '@/lib/client/data'
import { useSpark } from '@/lib/client/spark'
import { useNow } from '@/lib/client/time'
import { PLACES, townTime, whereIs } from '@/lib/town'

/** Someone they were just told about. It belongs to the words that named them: once the talk moves on, Discover has them. */
export function Introduced({ slug, by, said }: { slug: string; by: string; said: string }) {
  const spirit = useSpirit(slug)
  const met = useBonds().has(slug)
  const spark = useSpark()
  const { plans } = useTown()
  const now = useNow()
  if (!spirit || met || !new RegExp(`\\b${spirit.name}\\b`, 'i').test(said)) return null
  const doing = now ? whereIs(spirit, townTime(new Date(now)), plans) : null
  return (
    <motion.section aria-label={`${by} wants you to meet ${spirit.name}`} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mx-4 mt-5 flex items-center gap-3 rounded-2xl bg-card p-3">
      <Avatar spirit={spirit} size={56} />
      <p className="min-w-0 flex-1 leading-snug">
        <span className="block font-bold">Meet {spirit.name}</span>
        <span className="line-clamp-2 text-sm text-muted">{doing ? `At ${PLACES[doing.place].name} right now` : spirit.tagline}</span>
      </p>
      <button type="button" onClick={() => void spark(slug, `${by} said I should come and find you.`)} className="btn btn-plain shrink-0 px-4">
        Say hi
      </button>
    </motion.section>
  )
}
