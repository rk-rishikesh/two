'use client'

import { CircleDot, Hand, Spade, type LucideIcon } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useEffectEvent, useState } from 'react'
import useSWRImmutable from 'swr/immutable'
import { usePurse } from '@/components/night/purse'
import { useOverlayOpen, useOverlays } from '@/components/overlays'
import { lineOf, TABLES } from '@/lib/after-dark'
import { post } from '@/lib/client/api'
import type { MovesDto } from '@/lib/types'

const MOVES = '/api/after-dark/moves'
const useAsked = (slug: string, after: string | null, ideas: boolean) =>
  useSWRImmutable<MovesDto>(after ? [MOVES, slug, after, ideas] : null, () => post(MOVES, { slug, ideas }), { shouldRetryOnError: false })

/** Whether what they just said is something to act on. Asked once for each thing they say. */
export const useMoment = (slug: string, after: string | null) => useAsked(slug, after, false).data

/** The real table of whoever runs one. What happened there is told in the chat as soon as they get up. */
export function useTable(slug: string, onDone: (line: string) => void) {
  const game = TABLES[slug]
  const { open } = useOverlays()
  const covered = useOverlayOpen()
  const { chips } = usePurse()
  /** What they had when they sat down. */
  const [stake, setStake] = useState<number | null>(null)
  const settle = useEffectEvent(() => {
    const won = chips - (stake ?? chips)
    setStake(null)
    if (won) onDone(`*I ${won > 0 ? 'win' : 'lose'} ${Math.abs(won)} chips at your table*`)
  })
  useEffect(() => {
    if (stake === null || covered) return
    // A wheel that was still turning pays out on the way.
    const timer = setTimeout(() => settle(), 500)
    return () => clearTimeout(timer)
  }, [stake, covered])
  if (!game) return null
  return {
    label: game === 'roulette' ? 'Play roulette' : 'Play blackjack',
    Icon: game === 'roulette' ? CircleDot : Spade,
    sit: () => {
      setStake(chips)
      open({ kind: 'casino', game })
    },
  }
}
type Table = ReturnType<typeof useTable>

/**
 * Over the place where they write. Mostly there is only a way to ask for an idea, because talking is theirs
 * to do. Buttons come when there is something to do.
 */
export function Moves({ slug, after, moment, table, onPick }: { slug: string; /** What was said last. */ after: string; moment: MovesDto | undefined; table: Table; onPick: (line: string) => void }) {
  const [stuck, setStuck] = useState(false)
  const { data: ideas, error } = useAsked(slug, stuck ? after : null, true)
  const moves = stuck ? ideas?.moves : moment?.moves
  const play = !stuck && moment?.play
  if (stuck && !ideas && !error) return <p role="status" className="animate-breathe px-4 pb-3 text-sm text-[#ffc4de]">Looking around…</p>
  if (moves?.length || play) {
    return (
      <ul aria-label="What you could do" className="flex flex-wrap gap-2 px-3 pb-3">
        {play && table && <Move icon={table.Icon} text={table.label} onPick={table.sit} />}
        {moves?.map((text, index) => <Move key={text} index={index} icon={Hand} text={text} onPick={() => onPick(lineOf(text))} />)}
      </ul>
    )
  }
  return (
    <button type="button" onClick={() => setStuck(true)} className="mb-1 ml-3 min-h-10 self-start px-1 text-sm font-medium text-white/60 underline decoration-white/25 underline-offset-4 [text-shadow:0_1px_8px_black] hover:text-[#ffc4de]">
      Not sure what to do?
    </button>
  )
}

function Move({ icon: Icon, text, index = 0, onPick }: { icon: LucideIcon; text: string; index?: number; onPick: () => void }) {
  return (
    <motion.li initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25, delay: index * 0.07 }}>
      <button type="button" onClick={onPick} className="move flex min-h-11 items-center gap-2.5 px-4 py-2 text-left leading-snug font-semibold">
        <Icon aria-hidden className="size-[1.125rem] shrink-0 text-[#ff9ecb]" /> {text}
      </button>
    </motion.li>
  )
}
