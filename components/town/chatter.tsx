'use client'

import { MessageCircle } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState, type CSSProperties } from 'react'
import { useSpirits } from '@/lib/client/data'
import { listOf } from '@/lib/list-of'
import type { TownSceneDto } from '@/lib/types'

const LINE_MS = 4200

/** What two people are saying to each other right now, a line at a time, above where they stand. */
export function Chatter({ scene, style, onOpen }: { scene: TownSceneDto; style: CSSProperties; onOpen: () => void }) {
  const spirits = useSpirits()
  const [at, setAt] = useState(0)
  useEffect(() => {
    // Said once. After that the bubble only shows that they are still at it.
    if (at >= scene.lines.length) return
    const timer = setTimeout(() => setAt(at + 1), LINE_MS)
    return () => clearTimeout(timer)
  }, [at, scene.lines.length])
  const line = scene.lines[at]
  const names = scene.who.map((slug) => spirits.find((spirit) => spirit.slug === slug)?.name ?? 'Someone')
  return (
    <div style={style} className="absolute z-[5] h-0 w-0">
      <button
        type="button"
        data-testid={`chatter-${scene.place}`}
        aria-label={`Listen in on ${listOf(names)}`}
        onClick={(event) => {
          event.stopPropagation()
          onOpen()
        }}
        // Clears the heads of whoever is standing there.
        className={`absolute bottom-[5.25rem] left-0 ${line ? 'w-44' : 'min-h-11'} -translate-x-1/2 rounded-2xl bg-white px-3 py-2 text-left text-[0.8125rem] leading-snug font-medium text-ink shadow-xl after:absolute after:-bottom-1.5 after:left-1/2 after:size-3 after:-translate-x-1/2 after:rotate-45 after:rounded-[3px] after:bg-white`}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span key={at} className="line-clamp-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
            {line ? (
              <>
                <span className="font-bold">{names[scene.who.indexOf(line.who)]}:</span> {line.text}
              </>
            ) : (
              <MessageCircle aria-hidden className="size-5" />
            )}
          </motion.span>
        </AnimatePresence>
      </button>
    </div>
  )
}
