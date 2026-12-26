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

/** Where it happened, on the map, until it is solved. */
export function CaseMark() {
  const { open } = useOverlays()
  const found = useCase().data?.case
  if (!found || found.reveal) return null
  const clues = found.talk.length ? found.notebook.length : 0
  return (
    <button
      type="button"
      data-testid="case-mark"
      onClick={(event) => {
        event.stopPropagation()
        open({ kind: 'case' })
      }}
      className="group flex items-center gap-2 rounded-full bg-lit py-1 pr-3.5 pl-1 text-ink shadow-[0_0_28px_4px_rgb(232_180_76/0.55)] transition-transform hover:scale-105"
    >
      <span className="relative grid size-8 shrink-0 place-items-center rounded-full bg-ink text-lit">
        <span aria-hidden className="absolute inset-0 animate-ping rounded-full border-2 border-lit [animation-duration:2.4s]" />
        <Search aria-hidden className="size-4" strokeWidth={2.6} />
      </span>
      <span className="text-left text-[0.8125rem] leading-tight font-bold whitespace-nowrap">
        {found.title}
        {clues > 0 && <span className="block text-[0.6875rem] font-semibold opacity-75">{clues} {clues === 1 ? 'clue' : 'clues'} so far</span>}
      </span>
    </button>
  )
}

/** The way to it on a phone, which shows only part of the town. Until it has been opened. */
export function CaseCard() {
  const { open } = useOverlays()
  const seen = useSeenStories()
  const found = useCase().data?.case
  if (!found) return null
  if (found.reveal || seen.includes(caseSeen(found.week))) return null
  return (
    <div data-testid="case-card" className="mx-3 mb-2 flex items-center gap-3 rounded-xl border border-lit/40 bg-[#2b2417] p-3 lg:hidden">
      <Search aria-hidden className="size-5 shrink-0 text-lit" />
      <p className="min-w-0 flex-1 leading-snug">
        <span className="block text-sm text-muted">The Weekly Case</span>
        <span className="line-clamp-2 font-bold">{found.title}</span>
      </p>
      <button type="button" onClick={() => open({ kind: 'case' })} className="btn btn-lit shrink-0 px-4">
        Investigate
      </button>
    </div>
  )
}
