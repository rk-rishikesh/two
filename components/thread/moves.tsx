'use client'

import { CircleDot, Hand, MessageCircle, Spade, type LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import { useState } from 'react'
import useSWRImmutable from 'swr/immutable'
import { usePurse } from '@/components/night/purse'
import { useOverlays } from '@/components/overlays'
import { lineOf, TABLES } from '@/lib/after-dark'
import { post } from '@/lib/client/api'
import type { MoveDto } from '@/lib/types'

/** Asked for once for each thing they say. */
export const useMoves = (slug: string, after: string | null) =>
  useSWRImmutable<{ moves: MoveDto[] }>(after ? ['/api/after-dark/moves', slug, after] : null, () => post('/api/after-dark/moves', { slug }), { shouldRetryOnError: false }).data?.moves

/** What the user could do or say now. In the casino there is always the table as well. */
export function Moves({ slug, name, moves, onPick }: { slug: string; name: string; moves: readonly MoveDto[] | undefined; onPick: (line: string) => void }) {
  const { open } = useOverlays()
  const { chips } = usePurse()
  const table = TABLES[slug]
  /** What they had when they sat down to play. */
  const [stake, setStake] = useState<number | null>(null)
  const won = stake === null ? 0 : chips - stake
  const told = won > 0 ? `I just won ${won} chips off you` : `You just took ${-won} of my chips`
  return (
    <ul aria-label="What you could do" className="flex flex-col gap-2 px-3 pb-3 lg:px-0">
      {won !== 0 && <Move icon={MessageCircle} text={told} spoken onPick={() => { setStake(null); onPick(told) }} />}
      {moves?.slice(0, won ? 2 : 3).map((move, index) => <Move key={move.text} index={index} icon={move.act ? Hand : MessageCircle} text={move.text} spoken={!move.act} onPick={() => onPick(lineOf(move))} />)}
      {!moves && [0, 1, 2].map((index) => <li key={index} aria-hidden className="move min-h-12 animate-pulse opacity-40" style={{ animationDelay: `${index * 140}ms` }} />)}
      {table && (
        <Move icon={table === 'roulette' ? CircleDot : Spade} text={table === 'roulette' ? `Play roulette with ${name}` : `Play blackjack with ${name}`} index={3} onPick={() => { setStake(chips); open({ kind: 'casino', game: table }) }} />
      )}
    </ul>
  )
}

function Move({ icon: Icon, text, spoken = false, index = 0, onPick }: { icon: LucideIcon; text: string; /** Said out loud, and not done. */ spoken?: boolean; index?: number; onPick: () => void }) {
  return (
    <motion.li initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25, delay: index * 0.07 }}>
      <button type="button" onClick={onPick} className="move flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left text-base leading-snug font-semibold lg:text-lg">
        <Icon aria-hidden className="size-[1.125rem] shrink-0 text-[#ff9ecb]" />
        <span>{spoken ? `“${text}”` : text}</span>
      </button>
    </motion.li>
  )
}
