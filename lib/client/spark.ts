'use client'

import { useCallback } from 'react'
import { useOverlays } from '@/components/overlays'
import { confirmAdult } from '@/lib/client/age'
import { ApiFailure, post, startSession } from '@/lib/client/api'
import { ME, threadKey, useRefresh } from '@/lib/client/data'
import { settleBond, startBond } from '@/lib/client/stores'
import type { ChatEvent, InboxRow } from '@/lib/types'

type SparkResult = { created: boolean; row: InboxRow; blocked: Extract<ChatEvent, { type: 'blocked' }> | null }

/** Shows the bond straight away and lets the server catch up. Undone if it cannot. */
export function useSpark() {
  const { open, toast } = useOverlays()
  const { putRow, mutate } = useRefresh()

  return useCallback(
    async (slug: string, text?: string) => {
      if (!(await confirmAdult(startSession))) return
      navigator.vibrate?.(18)
      startBond(slug)
      open({ kind: 'bond', slug })
      try {
        const { row, blocked } = await post<SparkResult>('/api/matches', { slug, text })
        await putRow(row)
        settleBond(slug, true)
        // They may already be in the chat, which loaded before their line got there.
        if (text) void mutate(threadKey(slug))
        if (blocked) {
          toast(blocked.message)
          if (blocked.locked) await mutate(ME)
        }
      } catch (error) {
        settleBond(slug, false)
        toast(error instanceof ApiFailure ? error.message : 'That didn’t go through. Try again.')
      }
    },
    [open, toast, putRow, mutate],
  )
}
