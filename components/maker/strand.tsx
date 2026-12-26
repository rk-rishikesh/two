'use client'

import { motion } from 'motion/react'

const COLOURS = ['#ff7a59', '#ffd23d', '#4fd8c8', '#35a9ff', '#a868ff', '#ff5c8a']
const RUNGS = 16
const WIDE = 320
const TALL = 56

/** The DNA so far: one rung lights up for every pick. It turns while someone is being made. */
export function Strand({ filled, turning = false }: { filled: number; turning?: boolean }) {
  return (
    <svg aria-hidden viewBox={`0 0 ${WIDE} ${TALL}`} className="h-14 w-full">
      {Array.from({ length: RUNGS }, (_, index) => {
        const x = 12 + (index * (WIDE - 24)) / (RUNGS - 1)
        const phase = (index / RUNGS) * Math.PI * 3
        const reach = Math.cos(phase) * 21
        const lit = index < Math.round(filled * RUNGS)
        const colour = lit ? COLOURS[index % COLOURS.length] : 'rgb(255 255 255 / 0.18)'
        // Seen from the side, a turning helix is every rung getting shorter and longer in turn.
        const turn = turning ? { animate: { scaleY: [1, -1, 1] }, transition: { duration: 2.6, repeat: Infinity, ease: 'easeInOut' as const, delay: index * 0.09 } } : {}
        return (
          <motion.g key={index} style={{ transformBox: 'fill-box', transformOrigin: 'center' }} {...turn}>
            <line x1={x} x2={x} y1={TALL / 2 - reach} y2={TALL / 2 + reach} stroke={colour} strokeWidth="2.5" strokeLinecap="round" opacity={lit ? 0.55 : 1} className="transition-[stroke]" />
            <circle cx={x} cy={TALL / 2 - reach} r="4.2" fill={colour} className="transition-[fill]" />
            <circle cx={x} cy={TALL / 2 + reach} r="4.2" fill={colour} className="transition-[fill]" />
          </motion.g>
        )
      })}
    </svg>
  )
}
