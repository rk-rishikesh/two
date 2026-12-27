'use client'

import { useSyncExternalStore } from 'react'
import { toPurse, type Purse } from '@/lib/casino/chips'
import { ADULT_KEY, BONDS_KEY, CHIPS_KEY, ENTERED_KEY, TASTE_KEY } from '@/lib/storage-keys'
import { toTaste, type Taste } from '@/lib/taste'

/** Small localStorage-backed stores. Private browsing can refuse storage, so memory is the fallback. */
function createStore<T>(key: string, empty: T, parse: (raw: string) => T | null) {
  const listeners = new Set<() => void>()
  let raw: string | null | undefined
  let value = empty

  const read = (): T => {
    let next: string | null
    try {
      next = localStorage.getItem(key)
    } catch {
      return value
    }
    // Snapshots have to be stable between reads, so only parse when the text changed.
    if (next !== raw) {
      raw = next
      value = next === null ? empty : (parse(next) ?? empty)
    }
    return value
  }
  const announce = () => listeners.forEach((listener) => listener())
  const onStorage = (event: StorageEvent) => {
    if (event.key === key || event.key === null) announce()
  }
  const subscribe = (listener: () => void) => {
    if (listeners.size === 0) window.addEventListener('storage', onStorage)
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
      if (listeners.size === 0) window.removeEventListener('storage', onStorage)
    }
  }

  return {
    get: read,
    set(next: T | null) {
      try {
        if (next === null) localStorage.removeItem(key)
        else localStorage.setItem(key, typeof next === 'string' ? next : JSON.stringify(next))
      } catch {
        value = next ?? empty
      }
      announce()
    },
    use: (): T => useSyncExternalStore(subscribe, read, () => empty),
  }
}

const parseJson = (raw: string): unknown => {
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

/** When the visitor first stepped into town. The inline script in the root layout reads it too. */
export const enteredStore = createStore<string>(ENTERED_KEY, '', (raw) => raw)

/** What they said when they were asked whether they are 18 or over. Empty until then. The server has the last word. */
export const adultStore = createStore<'' | 'yes' | 'no'>(ADULT_KEY, '', (raw) => (raw === 'yes' || raw === 'no' ? raw : ''))

/** Onboarding answers. Null means they have not been asked yet. */
export const tasteStore = createStore<Taste | null>(TASTE_KEY, null, (raw) => toTaste(parseJson(raw)))

/** Play chips for the casino. Worth nothing, so this browser may keep them. */
export const purseStore = createStore<Purse | null>(CHIPS_KEY, null, (raw) => toPurse(parseJson(raw)))

/** Slugs already bonded with, so the deck is right before the inbox has loaded. */
const NO_BONDS: readonly string[] = []
export const bondsStore = createStore<readonly string[]>(BONDS_KEY, NO_BONDS, (raw) => {
  const value = parseJson(raw)
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : null
})
/** Sparks the server has not confirmed yet. The inbox does not list them, and must not undo them. */
const sparking = new Set<string>()

export function startBond(slug: string) {
  sparking.add(slug)
  bondsStore.set([...new Set([...bondsStore.get(), slug])])
}
export function settleBond(slug: string, kept: boolean) {
  sparking.delete(slug)
  if (!kept) bondsStore.set(bondsStore.get().filter((item) => item !== slug))
}
/** Brings the local list in line with the inbox. */
export function rememberBonds(slugs: readonly string[]) {
  const next = [...new Set([...slugs, ...sparking])]
  const current = bondsStore.get()
  if (current.length === next.length && next.every((slug) => current.includes(slug))) return
  bondsStore.set(next.length ? next : null)
}

/** Story frames that have been watched. Only dims a ring. */
const seenStore = createStore<readonly string[]>('sw.seen', NO_BONDS, (raw) => {
  const value = parseJson(raw)
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : null
})
export const useSeenStories = seenStore.use
export function markStorySeen(id: string) {
  if (!seenStore.get().includes(id)) seenStore.set([...seenStore.get(), id].slice(-200))
}

/** The last challenge they looked at. Being decided makes it new again. */
export const twistStore = createStore<string>('sw.twist', '', (raw) => raw)

/** How far they have read on Murmur, on the town's clock. */
type Read = { posts: number; answers: number }
const NOTHING_READ: Read = { posts: 0, answers: 0 }
export const readStore = createStore<Read>('sw.murmur', NOTHING_READ, (raw) => {
  const value = parseJson(raw) as Partial<Read> | null
  return typeof value?.posts === 'number' && typeof value.answers === 'number' ? { posts: value.posts, answers: value.answers } : null
})

export type SavedByok =
  | { provider: 'openrouter' | 'together'; apiKey: string; model: string }
  | { provider: 'runpod'; apiKey: string; model: string; endpointId: string }

/** The visitor's own AI key. Lives here and nowhere else; it is sent along with each chat. */
export const byokStore = createStore<SavedByok | null>('sw.byok', null, (raw) => {
  const value = parseJson(raw) as Partial<Record<keyof Extract<SavedByok, { provider: 'runpod' }>, unknown>> | null
  if (!value || typeof value.apiKey !== 'string' || typeof value.model !== 'string') return null
  if (value.provider === 'runpod') {
    return typeof value.endpointId === 'string' ? { provider: 'runpod', apiKey: value.apiKey, model: value.model, endpointId: value.endpointId } : null
  }
  return value.provider === 'openrouter' || value.provider === 'together' ? { provider: value.provider, apiKey: value.apiKey, model: value.model } : null
})
