'use client'

import { useSyncExternalStore } from 'react'
import { adultStore } from '@/lib/client/stores'

/**
 * Anyone can look around town. Chats are for adults, and so is After Dark, so whoever starts one is asked, once,
 * whether they are 18 or over. components/age-question.tsx does the asking.
 */
type Question = { answer: (isAdult: boolean) => void; answered: Promise<boolean> }
let question: Question | null = null
const listeners = new Set<() => void>()

const show = (next: Question | null) => {
  question = next
  listeners.forEach((listener) => listener())
}

/** True when they are, now or already. `tell` lets the server know. Calls share one question. */
export async function confirmAdult(tell: () => Promise<unknown>): Promise<boolean> {
  if (adultStore.get() === 'yes') return true
  if (!question) {
    let answer: Question['answer'] = () => {}
    const answered = new Promise<boolean>((resolve) => (answer = resolve)).then(async (isAdult) => {
      if (isAdult) {
        adultStore.set('yes')
        // If this fails, the next request finds out and tells it again.
        await tell().catch(() => {})
      }
      show(null)
      return isAdult
    })
    show({ answer, answered })
  }
  return question!.answered
}

export const useAgeQuestion = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    () => question,
    () => null,
  )
