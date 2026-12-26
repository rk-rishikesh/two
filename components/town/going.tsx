'use client'

import { Check } from 'lucide-react'
import { useState } from 'react'
import type { TownTableDto } from '@/lib/types'

export const LATER = { morning: 'This morning', day: 'This afternoon', evening: 'This evening', night: 'Tonight' } as const
export const PARTS = ['morning', 'day', 'evening', 'night'] as const

/** Come along, or say so ahead of time. `when` is how many parts of the day away it is. */
export function Going({ when, table, onGo, onPromise }: { when: number; table?: TownTableDto; onGo: () => void; onPromise: (going: boolean) => Promise<unknown> }) {
  const [busy, setBusy] = useState(false)
  if (when < 0 && !table?.open) return table?.went ? <span className="shrink-0 text-sm font-bold">You went</span> : null
  if (when <= 0) {
    return (
      <button type="button" onClick={onGo} className="press press-dark shrink-0">
        {table?.open ? 'Go back' : 'Go'}
      </button>
    )
  }
  const going = table !== undefined
  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={going}
      onClick={() => {
        setBusy(true)
        void onPromise(!going).finally(() => setBusy(false))
      }}
      className="press flex shrink-0 items-center gap-1.5"
    >
      {going && <Check aria-hidden className="size-4" strokeWidth={3} />} I’ll be there
    </button>
  )
}
