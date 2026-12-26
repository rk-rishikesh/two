'use client'

import { Search } from 'lucide-react'
import { useOverlays } from '@/components/overlays'
import { useCase } from '@/lib/client/data'
import { useSeenStories } from '@/lib/client/stores'

export const caseSeen = (week: string) => `case:${week}`

export function CaseButton() {
  const { open } = useOverlays()
  const seen = useSeenStories()
  const found = useCase().data?.case
  if (!found) return null
  const fresh = !seen.includes(caseSeen(found.week))
  return (
    <button type="button" onClick={() => open({ kind: 'case' })} aria-label={fresh ? 'The Weekly Case, not opened yet' : 'The Weekly Case'} className="glass relative grid size-11 place-items-center rounded-full">
      <Search aria-hidden className="size-5" />
      {fresh && <span aria-hidden className="absolute top-0 right-0 size-3 rounded-full border-2 border-ink bg-lit" />}
    </button>
  )
}

/** Always there on a desktop. A phone has little room, so only until it has been opened. */
export function CaseCard() {
  const { open } = useOverlays()
  const seen = useSeenStories()
  const found = useCase().data?.case
  if (!found) return null
  const isNew = !seen.includes(caseSeen(found.week))
  const clues = found.notebook.length
  return (
    <div data-testid="case-card" className={`${isNew ? 'flex' : 'hidden lg:flex'} mx-3 mb-2 items-center gap-3 rounded-xl border border-lit/40 bg-[#2b2417] p-3`}>
      <Search aria-hidden className="size-5 shrink-0 text-lit" />
      <p className="min-w-0 flex-1 leading-snug">
        <span className="block text-sm text-muted">The Weekly Case</span>
        <span className="line-clamp-2 font-bold">{found.title}</span>
        {!isNew && <span className="block text-sm text-muted">{found.reveal ? (found.reveal.solved ? 'You solved it' : 'Closed') : `${clues} ${clues === 1 ? 'clue' : 'clues'} so far`}</span>}
      </p>
      <button type="button" onClick={() => open({ kind: 'case' })} className="btn btn-lit shrink-0 px-4">
        {found.reveal ? 'Look' : isNew ? 'Investigate' : 'Go on'}
      </button>
    </div>
  )
}
