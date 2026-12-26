'use client'

import { useCallback } from 'react'
import { ON_THE_HOUSE, purseFor } from '@/lib/casino/chips'
import { purseStore } from '@/lib/client/stores'
import { useNow } from '@/lib/client/time'

const today = () => new Date().toLocaleDateString('en-CA')

/** The chips in their pocket. A new day fills it up again. */
export function usePurse() {
  const stored = purseStore.use()
  // Read again as the clock goes, so that midnight counts.
  useNow()
  const { chips } = purseFor(stored, today())
  const change = useCallback((by: number) => {
    const purse = purseFor(purseStore.get(), today())
    purseStore.set({ ...purse, chips: Math.max(0, purse.chips + by) })
  }, [])
  const borrow = useCallback(() => change(ON_THE_HOUSE), [change])
  return { chips, change, borrow }
}
