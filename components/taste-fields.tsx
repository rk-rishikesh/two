'use client'

import { Check } from 'lucide-react'
import { INTENTS, VIBES, type GenderId, type Taste } from '@/lib/taste'

type Props = { taste: Taste; onChange: (taste: Taste) => void }

const YOU: { id: GenderId | null; label: string }[] = [
  { id: 'WOMAN', label: 'A woman' },
  { id: 'MAN', label: 'A man' },
  { id: 'NON_BINARY', label: 'Non-binary' },
  { id: null, label: 'Rather not say' },
]
export const THEM: { id: GenderId; label: string }[] = [
  { id: 'WOMAN', label: 'Women' },
  { id: 'MAN', label: 'Men' },
  { id: 'NON_BINARY', label: 'Non-binary people' },
]

export const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((other) => other !== item) : [...list, item])

export function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`btn border ${on ? 'border-lit bg-lit/20 text-white' : 'border-line bg-card text-fg'}`}
    >
      {on && <Check aria-hidden className="size-4" strokeWidth={3} />}
      {children}
    </button>
  )
}

export function IntentsField({ taste, onChange }: Props) {
  return (
    <div role="group" aria-label="You’re here for" className="flex flex-wrap gap-2.5">
      {INTENTS.map(({ id, label }) => (
        <Choice key={id} on={taste.intents.includes(id)} onClick={() => onChange({ ...taste, intents: toggle(taste.intents, id) })}>
          {label}
        </Choice>
      ))}
    </div>
  )
}

export function YouField({ taste, onChange }: Props) {
  return (
    <div role="group" aria-label="You are" className="flex flex-wrap gap-2.5">
      {YOU.map(({ id, label }) => (
        <Choice key={label} on={taste.gender === id} onClick={() => onChange({ ...taste, gender: id })}>
          {label}
        </Choice>
      ))}
    </div>
  )
}

export function MeetsField({ taste, onChange }: Props) {
  return (
    <div role="group" aria-label="You want to hang out with" className="flex flex-wrap gap-2.5">
      {THEM.map(({ id, label }) => (
        <Choice key={id} on={taste.meets.includes(id)} onClick={() => onChange({ ...taste, meets: toggle(taste.meets, id) })}>
          {label}
        </Choice>
      ))}
      <Choice on={taste.meets.length === 0} onClick={() => onChange({ ...taste, meets: [] })}>
        Everyone
      </Choice>
    </div>
  )
}

export function VibesField({ taste, onChange }: Props) {
  return (
    <div role="group" aria-label="You’re into" className="flex flex-wrap gap-2">
      {VIBES.map(({ id, label }) => (
        <Choice key={id} on={taste.vibes.includes(id)} onClick={() => onChange({ ...taste, vibes: toggle(taste.vibes, id) })}>
          {label}
        </Choice>
      ))}
    </div>
  )
}
