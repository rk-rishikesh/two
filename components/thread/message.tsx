'use client'

import { Bookmark, Pause, Play } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { useVoice } from '@/lib/client/voice'
import { acted } from '@/components/thread/acted'
import { partsOf } from '@/lib/chat/parts'
import type { MessageDto, PublicSpirit } from '@/lib/types'

const LONG_PRESS_MS = 430

/** Hold anywhere on a message to keep it. The bookmark does the same for mice and keyboards. */
export function useLongPress(onLongPress: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const from = useRef({ x: 0, y: 0 })
  const cancel = () => clearTimeout(timer.current)
  useEffect(() => cancel, [])
  return {
    onPointerDown: (event: React.PointerEvent) => {
      if (event.button !== 0 || (event.target as Element).closest('button')) return
      from.current = { x: event.clientX, y: event.clientY }
      cancel()
      timer.current = setTimeout(() => {
        navigator.vibrate?.(14)
        onLongPress()
      }, LONG_PRESS_MS)
    },
    onPointerMove: (event: React.PointerEvent) => {
      if (Math.hypot(event.clientX - from.current.x, event.clientY - from.current.y) > 9) cancel()
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
  }
}

/** A run of messages from one side: a name, then a coloured bar down the left. No bubbles. */
export function Group({ role, name, children }: { role: 'user' | 'spirit'; name: string; children: ReactNode }) {
  const color = role === 'user' ? 'var(--color-you)' : 'var(--color-spirit)'
  return (
    <section className="mt-4 px-4" data-role={role}>
      <h3 className="mb-1 text-xs font-bold tracking-wide uppercase" style={{ color }}>
        {name}
      </h3>
      <div className="border-l-[3px]" style={{ borderColor: color }}>
        {children}
      </div>
    </section>
  )
}

export function TextLine({ message, onSave }: { message: MessageDto; onSave: (saved: boolean) => void }) {
  const press = useLongPress(() => onSave(!message.saved))
  return (
    <div {...press} className={`flex items-start gap-1 pl-3 transition-colors pointer-coarse:select-none ${message.saved ? 'bg-white/[0.07]' : ''}`}>
      <div className="min-w-0 flex-1">
        {(message.role === 'spirit' ? partsOf(message.text ?? '') : [message.text]).map((part, index) => (
          <p key={index} className="py-1.5 text-[1.0625rem] leading-snug break-words whitespace-pre-wrap">
            {message.role === 'spirit' ? acted(part ?? '') : part}
          </p>
        ))}
      </div>
      <SaveButton saved={message.saved} onSave={onSave} />
    </div>
  )
}

export function SaveButton({ saved, onSave }: { saved: boolean; onSave: (saved: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onSave(!saved)}
      aria-pressed={saved}
      aria-label="Save to Lore"
      title={saved ? 'In your Lore. Tap to let it go' : 'Save to Lore'}
      className={`grid size-9 shrink-0 place-items-center rounded-full ${saved ? 'text-streak' : 'text-white/45 hover:text-white'}`}
    >
      <Bookmark aria-hidden className="size-[1.125rem]" fill={saved ? 'currentColor' : 'none'} />
    </button>
  )
}

const BARS = [5, 9, 14, 8, 17, 11, 20, 13, 7, 16, 21, 12, 8, 15, 10, 18, 9, 6, 13, 7, 11, 5]

export function VoiceLine({
  message,
  spirit,
  onPlay,
  onSave,
}: {
  message: MessageDto
  spirit: PublicSpirit
  onPlay: (supported: boolean) => void
  onSave: (saved: boolean) => void
}) {
  const { playing, play, stop, ms, isRecorded } = useVoice(spirit, message.text ?? '', message.voice)
  const seconds = Math.max(1, Math.round(ms / 1000))
  const press = useLongPress(() => onSave(!message.saved))
  return (
    <div {...press} className={`flex items-start gap-1 pl-3 ${message.saved ? 'bg-white/[0.07]' : ''}`}>
      <div className="min-w-0 flex-1 py-1.5">
        <button
          type="button"
          onClick={() => (playing ? stop() : onPlay(play()))}
          aria-label={playing ? 'Stop voice note' : 'Play voice note'}
          className={`flex h-12 items-center gap-3 rounded-full pr-5 pl-2 ${message.opened ? 'bg-white/[0.08]' : 'bg-voice/30'}`}
        >
          <span className="grid size-9 place-items-center rounded-full bg-voice text-ink">
            {playing ? <Pause aria-hidden className="size-4" fill="currentColor" /> : <Play aria-hidden className="size-4 translate-x-px" fill="currentColor" />}
          </span>
          <span aria-hidden className={`flex h-6 items-center gap-[3px] ${playing ? 'animate-breathe' : ''}`}>
            {BARS.map((height, index) => (
              <span key={index} className="w-[2.5px] rounded-full bg-voice" style={{ height }} />
            ))}
          </span>
          {isRecorded && <span className="text-sm text-muted tabular-nums">{`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`}</span>}
        </button>
        {message.opened && <p className="mt-1.5 text-[0.9375rem] leading-snug text-muted">“{message.text}”</p>}
      </div>
      <SaveButton saved={message.saved} onSave={onSave} />
    </div>
  )
}

export function Quiet({ children, pulse = false }: { children: ReactNode; pulse?: boolean }) {
  return <p className={`flex min-h-10 items-center gap-2 py-1.5 pl-3 text-[0.9375rem] text-muted ${pulse ? 'animate-breathe' : ''}`}>{children}</p>
}
