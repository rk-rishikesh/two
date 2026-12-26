'use client'

import { motion } from 'motion/react'
import { Play, Square } from 'lucide-react'
import { useOverlays } from '@/components/overlays'
import { useVoice } from '@/lib/client/voice'
import type { PublicSpirit } from '@/lib/types'

/** A few seconds of how they sound. */
export function VoicePreview({ spirit }: { spirit: PublicSpirit }) {
  const { toast } = useOverlays()
  const { playing, play, stop, ms } = useVoice(spirit, spirit.voiceLine)
  const seconds = Math.max(1, Math.round(ms / 1000))

  const toggle = () => {
    if (playing) stop()
    else if (!play()) toast('This browser can’t play voices.')
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={playing ? `Stop ${spirit.name}’s voice` : `Hear ${spirit.name}’s voice, ${seconds} seconds`}
      className="glass relative flex h-11 shrink-0 items-center gap-2 overflow-hidden rounded-full pr-4 pl-3 text-sm font-semibold"
    >
      {playing && (
        <motion.span
          aria-hidden
          className="absolute inset-0 origin-left bg-voice/55"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: ms / 1000, ease: 'linear' }}
        />
      )}
      {playing ? <Square aria-hidden className="relative size-4" fill="currentColor" /> : <Play aria-hidden className="relative size-4" fill="currentColor" />}
      <span className="relative">0:{String(seconds).padStart(2, '0')}</span>
    </button>
  )
}
