'use client'

import { useState } from 'react'
import { useSWRConfig } from 'swr'
import { useOverlays } from '@/components/overlays'
import { ApiFailure, post } from '@/lib/client/api'
import { ME, useMe, useRefresh } from '@/lib/client/data'
import { MESSAGE_PACK } from '@/lib/pricing'
import type { AllowanceDto, MeDto } from '@/lib/types'

const WARN_AT = 10

/** Nobody should find out mid-conversation. */
export function RunningLow({ allowance }: { allowance?: AllowanceDto }) {
  const left = allowance ? allowance.free + allowance.paid : Infinity
  if (left > WARN_AT || left === 0) return null
  return (
    <p role="status" className="px-6 pb-2 text-center text-xs text-muted">
      {left} {left === 1 ? 'message' : 'messages'} left today
    </p>
  )
}

/** Costs credits, so it is always a tap and never automatic. */
export function MoreMessages({ onBought }: { onBought: () => void }) {
  const { mutate } = useSWRConfig()
  const { data: me } = useMe()
  const { open, toast } = useOverlays()
  const { setCredits } = useRefresh()
  const [buying, setBuying] = useState(false)
  const { credits: price, messages } = MESSAGE_PACK

  const buy = async () => {
    if (me && me.credits < price) return open({ kind: 'checkout', needed: price })
    setBuying(true)
    try {
      const { credits, allowance } = await post<{ credits: number; allowance: AllowanceDto }>('/api/chat/more')
      await mutate<MeDto>(ME, (current) => current && { ...current, allowance }, { revalidate: false })
      await setCredits(credits)
      onBought()
    } catch (error) {
      setBuying(false)
      if (error instanceof ApiFailure && error.code === 'insufficient_credits') open({ kind: 'checkout', needed: price })
      else toast(error instanceof ApiFailure ? error.message : 'That didn’t go through. Try again.')
    }
  }

  return (
    <button type="button" onClick={buy} disabled={buying} className="btn btn-lit mt-3 min-h-11 text-sm">
      {messages} more for {price} {price === 1 ? 'credit' : 'credits'}
    </button>
  )
}
