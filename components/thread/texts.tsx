'use client'

import { useReducedMotion } from 'motion/react'
import { useEffect, useEffectEvent, useLayoutEffect, useState, type ReactNode } from 'react'
import { acted } from '@/components/thread/acted'
import { Reveal } from '@/components/thread/reveal'
import { partsOf } from '@/lib/chat/parts'

/** Long enough to look typed, short enough not to be a wait. */
const pauseFor = (next: string) => Math.min(1500, 500 + next.length * 14)

/** A reply as it arrives: one text, then the dots, then the next one. */
export function Texts({
  text,
  complete,
  dots,
  onStep,
  onShown,
  children,
}: {
  text: string
  complete: boolean
  dots: ReactNode
  /** The list got longer. */
  onStep: () => void
  onShown: () => void
  children: (part: ReactNode) => ReactNode
}) {
  const instant = useReducedMotion()
  const [at, setAt] = useState(0)
  const [pausing, setPausing] = useState(false)
  const parts = partsOf(text)
  const next = parts[at + 1]

  useEffect(() => {
    if (!pausing || next === undefined) return
    const timer = setTimeout(
      () => {
        setPausing(false)
        setAt(at + 1)
      },
      instant ? 0 : pauseFor(next),
    )
    return () => clearTimeout(timer)
    // The next text may still be arriving. Its length only matters when the pause begins.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pausing, at, instant])

  const step = useEffectEvent(onStep)
  useLayoutEffect(() => step(), [at, pausing])

  return (
    <>
      {parts.slice(0, at + 1).map((part, index) => (
        <div key={index} className="max-w-full">
          {children(
            index < at ? acted(part) : <Reveal text={part} complete={complete || next !== undefined} onShown={() => (next === undefined ? onShown() : setPausing(true))} />,
          )}
        </div>
      ))}
      {pausing && dots}
    </>
  )
}
