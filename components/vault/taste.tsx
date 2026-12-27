'use client'

import { useOverlays } from '@/components/overlays'
import { IntentsField, MeetsField, VibesField, YouField } from '@/components/taste-fields'
import { tasteStore } from '@/lib/client/stores'
import { useSaveTaste } from '@/lib/client/taste'
import { NO_TASTE, type Taste } from '@/lib/taste'

/** The onboarding answers, all on one page. Every tap saves. */
export function TasteSettings() {
  const taste = tasteStore.use() ?? NO_TASTE
  const save = useSaveTaste()
  const { toast } = useOverlays()
  const change = (next: Taste) => void save(next).catch(() => toast('That didn’t save. Try again.'))
  return (
    <section aria-labelledby="taste-title" className="text-center [&_[role=group]]:justify-center">
      <h2 id="taste-title" className="mb-5 text-center text-4xl font-bold tracking-tight lg:text-6xl">
        About you
      </h2>
      <p className="mb-2 font-bold">You’re here for</p>
      <IntentsField taste={taste} onChange={change} />
      <p className="mt-6 mb-2 font-bold">You want to hang out with</p>
      <MeetsField taste={taste} onChange={change} />
      <p className="mt-6 mb-2 font-bold">You’re into</p>
      <VibesField taste={taste} onChange={change} />
      <p className="mt-6 mb-2 font-bold">You are</p>
      <YouField taste={taste} onChange={change} />
      <p className="mt-2.5 text-xs text-muted">Only if you want people to know. This and what you’re into are shared with the AI that writes the replies.</p>
    </section>
  )
}
