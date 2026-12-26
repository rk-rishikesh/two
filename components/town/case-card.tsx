'use client'

import { Search } from 'lucide-react'
import { useOverlays } from '@/components/overlays'
import { useCase } from '@/lib/client/data'

export const caseSeen = (week: string) => `case:${week}`

/** Where it happened, on the map. Once it is closed it only keeps the answer. */
export function CaseMark() {
  const { open } = useOverlays()
  const found = useCase().data?.case
  if (!found) return null
  const clues = found.talk.length ? found.notebook.length : 0
  return (
    <button
      type="button"
      data-testid="case-mark"
      onClick={(event) => {
        event.stopPropagation()
        open({ kind: 'case' })
      }}
      className={`flex items-center gap-2 rounded-full py-1 pr-3.5 pl-1 transition-transform hover:scale-105 ${found.reveal ? 'glass' : 'bg-[#c9281f] text-white shadow-[0_0_30px_6px_rgb(226_45_34/0.6)]'}`}
    >
      <span className={`relative grid size-8 shrink-0 place-items-center rounded-full ${found.reveal ? 'bg-ink text-lit' : 'bg-white text-[#c9281f]'}`}>
        {!found.reveal && <span aria-hidden className="absolute inset-0 animate-ping rounded-full border-2 border-[#ff5a4d] [animation-duration:2.4s]" />}
        <Search aria-hidden className="size-4" strokeWidth={2.6} />
      </span>
      <span className="text-left text-[0.8125rem] leading-tight font-bold whitespace-nowrap">
        {found.title}
        {(found.reveal || clues > 0) && <span className="block text-[0.6875rem] font-semibold opacity-90">{found.reveal ? (found.reveal.solved ? 'You solved it' : 'Closed') : `${clues} ${clues === 1 ? 'clue' : 'clues'} so far`}</span>}
      </span>
    </button>
  )
}

/** The ground around it, lit red and taped off until the case is closed. It lies flat, as the town does. */
export function CaseZone() {
  const found = useCase().data?.case
  if (!found || found.reveal) return null
  return (
    <span aria-hidden data-testid="case-zone" className="block aspect-[1.75] w-full">
      <span className="absolute -inset-[22%] animate-breathe rounded-[50%] bg-[radial-gradient(closest-side,rgb(236_38_26/0.75),rgb(214_28_20/0.4)_55%,transparent)]" />
      <span className="absolute inset-0 rounded-[50%] border-[3px] border-dashed border-[#ff5142] bg-[#d3231a]/20 shadow-[0_0_18px_rgb(255_50_35/0.7),inset_0_0_26px_rgb(255_50_35/0.45)]" />
    </span>
  )
}

/** The way to it on a phone, which shows only part of the town. Until it is closed. */
export function CaseCard() {
  const { open } = useOverlays()
  const found = useCase().data?.case
  if (!found) return null
  if (found.reveal) return null
  return (
    <div data-testid="case-card" className="mx-3 mb-2 flex items-center gap-3 rounded-xl border border-[#e2382c]/60 bg-[#3a1512] p-3 lg:hidden">
      <Search aria-hidden className="size-5 shrink-0 text-[#ff6a5c]" />
      <p className="min-w-0 flex-1 leading-snug">
        <span className="block text-sm text-muted">The Weekly Case</span>
        <span className="line-clamp-2 font-bold">{found.title}</span>
      </p>
      <button type="button" onClick={() => open({ kind: 'case' })} className="btn shrink-0 bg-[#c9281f] px-4 text-white hover:bg-[#dc3a30]">
        {found.talk.length ? 'Go on' : 'Investigate'}
      </button>
    </div>
  )
}
