'use client'

import { useRef, useState } from 'react'
import { Sheet, useOverlays } from '@/components/overlays'
import { ApiFailure, post } from '@/lib/client/api'
import { useMe, useRefresh } from '@/lib/client/data'
import { CREDIT_PACKS, FREE_MESSAGES, type PackId } from '@/lib/pricing'

const CHAINS = [
  { id: 'BASE', label: 'Base' },
  { id: 'SOLANA', label: 'Solana' },
] as const

/** `crypto.randomUUID` is missing on plain http, which is how a phone opens the dev server. */
function newKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-')
}

export function CheckoutSheet({ needed, onClose }: { needed?: number; onClose: () => void }) {
  const { data: me } = useMe()
  const { toast } = useOverlays()
  const { setCredits } = useRefresh()
  const [pack, setPack] = useState<PackId>('night')
  const [chain, setChain] = useState<(typeof CHAINS)[number]['id']>('BASE')
  const [paying, setPaying] = useState(false)
  /** One key per attempt, so a retry after a dropped connection cannot pay twice. */
  const key = useRef<string | null>(null)
  const chosen = CREDIT_PACKS.find((item) => item.id === pack)!
  const off = me?.payments === 'off'

  const pay = async () => {
    setPaying(true)
    try {
      key.current ??= newKey()
      const { credits } = await post<{ credits: number }>('/api/credits/checkout', { pack, chain, key: key.current })
      await setCredits(credits)
      toast(`${chosen.credits} credits added`)
      onClose()
    } catch (error) {
      toast(error instanceof ApiFailure ? error.message : 'That didn’t go through. Try again.')
      setPaying(false)
    }
  }

  return (
    <Sheet label="Get credits" onClose={onClose}>
      <h2 className="font-sign text-3xl font-bold">{needed ? 'You’re short on credits' : 'Get credits'}</h2>
      <p className="mt-1 text-muted">
        {needed ? `This takes ${needed}, and you have ${me?.credits ?? 0}.` : `Ask for pictures, or keep talking past ${FREE_MESSAGES} messages a day.`}
      </p>

      <fieldset className="mt-5" disabled={off || paying}>
        <legend className="sr-only">Pack</legend>
        <div className="space-y-2">
          {CREDIT_PACKS.map((item) => (
            <label
              key={item.id}
              className="flex min-h-14 cursor-pointer items-center justify-between rounded-2xl border border-line px-4 has-checked:border-white has-checked:bg-white/[0.07] has-focus-visible:outline-2 has-focus-visible:outline-white"
            >
              <input
                type="radio"
                name="pack"
                value={item.id}
                checked={pack === item.id}
                onChange={() => {
                  setPack(item.id)
                  key.current = null
                }}
                className="sr-only"
              />
              <span className="font-semibold">{item.credits} credits</span>
              <span className="font-semibold tabular-nums">{item.usdc} USDC</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="mt-4" disabled={off || paying}>
        <legend className="mb-2 text-sm text-muted">Pay on</legend>
        <div className="grid grid-cols-2 gap-1 rounded-full bg-ink p-1">
          {CHAINS.map((item) => (
            <label
              key={item.id}
              className="grid min-h-11 cursor-pointer place-items-center rounded-full font-semibold text-muted has-checked:bg-white/15 has-checked:text-fg has-focus-visible:outline-2 has-focus-visible:outline-white"
            >
              <input type="radio" name="chain" value={item.id} checked={chain === item.id} onChange={() => setChain(item.id)} className="sr-only" />
              {item.label}
            </label>
          ))}
        </div>
      </fieldset>

      <button type="button" onClick={pay} disabled={off || paying} className="btn btn-plain mt-5 w-full text-lg">
        {off ? 'Not open yet' : paying ? 'Adding credits…' : `Pay ${chosen.usdc} USDC`}
      </button>
      {!off && <p className="mt-3 text-center text-sm text-streak">Test mode. No wallet opens and no money moves.</p>}
    </Sheet>
  )
}
