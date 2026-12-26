'use client'

import { useMe } from '@/lib/client/data'

/** Shown when the server has closed the account. There is nothing to press on purpose. */
export function LockedScreen() {
  const { data: me } = useMe()
  if (!me?.locked) return null
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="locked-title" className="absolute inset-0 z-[85] flex flex-col items-center justify-center bg-ink px-8 text-center">
      <h2 id="locked-title" className="text-2xl font-bold">
        Lights off
      </h2>
      <p className="mt-3 text-balance text-muted">{me.locked}</p>
    </div>
  )
}
