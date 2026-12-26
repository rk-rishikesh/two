'use client'

import { useCallback, useEffect, useEffectEvent } from 'react'
import { useSWRConfig } from 'swr'
import { saveTaste } from '@/lib/client/api'
import { ME, useMe } from '@/lib/client/data'
import { tasteStore } from '@/lib/client/stores'
import type { Taste } from '@/lib/taste'
import type { MeDto } from '@/lib/types'

/** Applies at once in this browser. The server copy is what the Spirits are told. */
export function useSaveTaste() {
  const { mutate } = useSWRConfig()
  return useCallback(
    async (taste: Taste) => {
      tasteStore.set(taste)
      await mutate(ME, await saveTaste(taste), { revalidate: false })
    },
    [mutate],
  )
}

/** The account wins, so another device needs no onboarding. Answers it never received are sent again. */
export function useTasteSync() {
  const { data: me } = useMe()
  const save = useSaveTaste()
  const sync = useEffectEvent((account: MeDto) => {
    const local = tasteStore.get()
    if (account.taste) {
      if (JSON.stringify(account.taste) !== JSON.stringify(local)) tasteStore.set(account.taste)
    } else if (local && !account.locked) {
      save(local).catch(() => {})
    }
  })
  useEffect(() => {
    if (me) sync(me)
  }, [me])
}
