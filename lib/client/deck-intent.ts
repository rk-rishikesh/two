'use client'

/** Lets the map put one Spirit on top of the discover deck. */
let wanted: string | null = null
const listeners = new Set<() => void>()

export function showCard(slug: string) {
  wanted = slug
  listeners.forEach((listener) => listener())
}
export function takeIntentCard(): string | null {
  const slug = wanted
  wanted = null
  return slug
}
export function onIntentCard(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
