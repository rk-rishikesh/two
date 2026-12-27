import { ArrowUpRight, Flame, GalleryVerticalEnd, Hourglass, MessageSquare, Square, Volume2 } from 'lucide-react'
import { LEVELS, type Level } from '@/lib/friendship'
import type { RowStatus, StreakDto } from '@/lib/types'

const STATUS: Record<RowStatus, { label: string; color: string; fresh: boolean }> = {
  'new-cards': { label: 'New Card', color: 'var(--color-deck)', fresh: true },
  'new-voice': { label: 'New Voice', color: 'var(--color-voice)', fresh: true },
  'new-chat': { label: 'New Chat', color: 'var(--color-chat)', fresh: true },
  bonded: { label: 'Say something', color: 'var(--color-muted)', fresh: false },
  opened: { label: 'Opened', color: 'var(--color-muted)', fresh: false },
  delivered: { label: 'Delivered', color: 'var(--color-chat)', fresh: false },
}

/** Filled means waiting for you. Outlined means done. */
function StatusIcon({ status }: { status: RowStatus }) {
  switch (status) {
    case 'new-cards':
      return <GalleryVerticalEnd aria-hidden className="size-4" strokeWidth={2.6} />
    case 'new-voice':
      return (
        <span aria-hidden className="grid size-[1.125rem] place-items-center rounded-[4px] bg-voice">
          <Volume2 className="size-3 text-ink" strokeWidth={3} />
        </span>
      )
    case 'new-chat':
      return <MessageSquare aria-hidden className="size-4" fill="currentColor" />
    case 'delivered':
      return <ArrowUpRight aria-hidden className="size-4" strokeWidth={2.6} />
    case 'opened':
      return <Square aria-hidden className="size-3.5" strokeWidth={2.6} />
    case 'bonded':
      return <MessageSquare aria-hidden className="size-4" strokeWidth={2.2} />
  }
}

export function StatusLine({ status, age }: { status: RowStatus; age: string }) {
  const { label, color, fresh } = STATUS[status]
  return (
    <span className="flex items-center gap-1.5 text-sm">
      <span className={`flex items-center gap-1.5 ${fresh ? 'font-bold' : 'font-medium'}`} style={{ color }}>
        <StatusIcon status={status} />
        {label}
      </span>
      {age && <span className="text-muted">· {age}</span>}
    </span>
  )
}

export function StreakBadge({ streak }: { streak: StreakDto }) {
  if (streak.count < 1) return null
  return (
    <span
      className="flex items-center gap-0.5 font-bold text-streak tabular-nums"
      aria-label={`${streak.count} day streak${streak.atRisk ? ', ends tonight' : ''}`}
      role="img"
    >
      <Flame aria-hidden className="size-4" fill="currentColor" strokeWidth={1.5} />
      {streak.count}
      {streak.atRisk && <Hourglass aria-hidden className="size-3.5" />}
    </span>
  )
}

/** Four bars, by daylight. The words for it are up to whoever shows it. */
export const Closeness = ({ level }: { level: Level }) => (
  <span aria-hidden className="flex gap-1">
    {LEVELS.map(({ name }, step) => (
      <span key={name} className={`h-1.5 w-3.5 rounded-sm ${step <= level ? 'bg-[#b35c45]' : 'bg-[#dccfb2]'}`} />
    ))}
  </span>
)
