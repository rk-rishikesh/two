'use client'

import { useReducedMotion } from 'motion/react'
import { acted } from '@/components/thread/acted'
import { useEffect, useEffectEvent, useState } from 'react'

/** Types out text that arrives in clauses, speeding up when it falls behind. */
export function Reveal({ text, complete, onShown }: { text: string; complete: boolean; onShown: () => void }) {
  const instant = useReducedMotion()
  const [length, setLength] = useState(0)
  const visible = instant ? text.length : Math.min(length, text.length)
  const finished = complete && visible >= text.length

  const shown = useEffectEvent(onShown)
  useEffect(() => {
    if (finished) shown()
  }, [finished])

  useEffect(() => {
    if (visible >= text.length) return
    const frame = requestAnimationFrame(() => setLength(visible + Math.max(1, Math.ceil((text.length - visible) / 22))))
    return () => cancelAnimationFrame(frame)
  }, [visible, text.length])

  return <>{acted(text.slice(0, visible))}</>
}
