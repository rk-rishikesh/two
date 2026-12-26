'use client'

import { Tv } from 'lucide-react'
import { useOverlays } from '@/components/overlays'
import { useTown } from '@/lib/client/data'
import { bulletinStore } from '@/lib/client/stores'
import { tuneIn } from '@/lib/client/tv'
import { programme } from '@/lib/news'

/** The latest bulletin, whether they have seen it, and a way to put it on. */
export function useNews() {
  const { open } = useOverlays()
  const latest = useTown().town?.news[0]
  const seen = bulletinStore.use()
  return {
    latest,
    isNew: latest !== undefined && seen !== latest.id,
    watch: () => {
      tuneIn(latest?.parts[0]?.voice?.url)
      open({ kind: 'news' })
    },
  }
}

export function NewsButton() {
  const { latest, isNew, watch } = useNews()
  if (!latest) return null
  return (
    <button type="button" onClick={watch} aria-label={isNew ? 'Channel Six, not watched yet' : 'Channel Six'} className="glass absolute top-[calc(env(safe-area-inset-top)+7rem)] left-3 grid size-11 place-items-center rounded-full">
      <Tv aria-hidden className="size-5" />
      {isNew && <span aria-hidden className="absolute top-0 right-0 size-3 rounded-full border-2 border-ink bg-[#ffd426]" />}
    </button>
  )
}

/** Something new is on. */
export function NewsCard() {
  const { latest, watch } = useNews()
  if (!latest) return null
  return (
    <div data-testid="news-card" className="mx-3 mb-2 flex items-center gap-3 rounded-2xl bg-[#ffd426] p-3 text-[#071238]">
      <Tv aria-hidden className="size-6 shrink-0" />
      <p className="min-w-0 flex-1 leading-snug">
        <span className="block text-sm font-medium">{programme(latest.hour)}</span>
        <span className="line-clamp-2 font-bold">{latest.parts.find(({ kind }) => kind === 'story')?.title}</span>
      </p>
      <button type="button" onClick={watch} className="min-h-11 shrink-0 rounded-full bg-[#071238] px-5 font-bold text-white">
        Watch
      </button>
    </div>
  )
}
