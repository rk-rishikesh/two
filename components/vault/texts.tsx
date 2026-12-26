'use client'

import { useSWRConfig } from 'swr'
import { useOverlays } from '@/components/overlays'
import { post } from '@/lib/client/api'
import { ME } from '@/lib/client/data'
import type { MeDto } from '@/lib/types'

export function TextSettings({ me }: { me?: MeDto }) {
  const { mutate } = useSWRConfig()
  const { toast } = useOverlays()
  const on = me?.textsFirst ?? true
  const flip = async () => {
    try {
      await mutate(ME, await post<MeDto>('/api/texts', { on: !on }), { revalidate: false })
    } catch {
      toast('That didn’t save. Try again.')
    }
  }
  return (
    <section aria-labelledby="texts-title" className="mt-10 px-5">
      <h2 id="texts-title" className="font-sign text-2xl font-bold">
        Texts
      </h2>
      <button type="button" role="switch" aria-checked={on} disabled={!me} onClick={flip} className="mt-3 flex min-h-12 w-full items-center gap-4 rounded-2xl bg-card px-4 py-3 text-left">
        <span className="flex-1">
          <span className="block font-semibold">People can text you first</span>
          <span className="mt-0.5 block text-sm text-muted">Twice a day at most, and never at night.</span>
        </span>
        <span aria-hidden className={`flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors ${on ? 'justify-end bg-[#3ddc84]' : 'justify-start bg-white/20'}`}>
          <span className="size-6 rounded-full bg-white" />
        </span>
      </button>
    </section>
  )
}
