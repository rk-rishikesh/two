'use client'

/**
 * Hands work to a thread that may not be on screen yet: a story reply, a snap from the camera
 * sheet, or just "put the cursor in the box".
 */
export type Intent = { slug: string; send?: { text: string; kind: 'text' | 'snap'; photo?: string } }

let pending: Intent | null = null
const listeners = new Set<() => void>()

export function intend(intent: Intent) {
  pending = intent
  listeners.forEach((listener) => listener())
}

export function takeIntent(slug: string): Intent | null {
  if (pending?.slug !== slug) return null
  const intent = pending
  pending = null
  return intent
}

export function onIntent(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
