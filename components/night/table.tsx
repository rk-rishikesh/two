'use client'

import { X } from 'lucide-react'
import { motion } from 'motion/react'
import Image from 'next/image'
import type { ReactNode } from 'react'
import { usePurse } from '@/components/night/purse'
import { Dialog } from '@/components/overlays'
import { nightPicture } from '@/lib/after-dark'
import { CHIP_SIZES, isBroke, ON_THE_HOUSE } from '@/lib/casino/chips'
import { useSpirit } from '@/lib/client/data'

/** A table at the Lucky Moth: the room behind, whoever runs it across from you, and the game. */
export function CasinoTable({ label, dealer, says, onClose, children }: { label: string; dealer: string; says: string; onClose: () => void; children: ReactNode }) {
  const spirit = useSpirit(dealer)
  const { chips } = usePurse()
  return (
    <Dialog label={label} onClose={onClose} size="full" className="overflow-clip bg-black">
      <Image src={nightPicture('casino')} alt="" fill sizes="100vw" className="scale-105 object-cover blur-[4px]" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/55" />
      {spirit && (
        <div aria-hidden className="person absolute inset-x-[-10%] top-0 h-[44%] opacity-70 lg:inset-x-auto lg:top-[4%] lg:-left-[4vw] lg:h-full lg:w-[42vw] lg:opacity-100">
          <Image src={spirit.teaserUrl} alt="" fill sizes="(max-width: 1023px) 120vw, 42vw" className="object-cover object-top" />
        </div>
      )}
      <div className="scroll-area absolute inset-0 flex flex-col">
        <header className="pad-top flex items-start gap-3 px-4 [text-shadow:0_1px_10px_black] lg:px-7 lg:pt-6">
          <div className="min-w-0 flex-1">
            <h2 className="neon text-3xl leading-tight font-bold tracking-tight lg:text-6xl">{label}</h2>
            <p className="text-sm text-white/85 lg:text-lg">
              The Lucky Moth{spirit && `, with ${spirit.name}`}
            </p>
          </div>
          <p data-testid="chips" data-chips={chips} className="flex min-h-11 items-center gap-2 rounded-full bg-black/60 px-4 font-bold tabular-nums backdrop-blur-md">
            <span aria-hidden className="chip size-5" /> {chips.toLocaleString('en')} <span className="sr-only">play chips</span>
          </p>
          <button type="button" onClick={onClose} aria-label="Leave the table" className="grid size-11 shrink-0 place-items-center rounded-full bg-black/60 backdrop-blur-md">
            <X aria-hidden className="size-6" />
          </button>
        </header>
        <div className="flex flex-1 flex-col justify-end gap-3 px-4 pt-6 pb-[calc(env(safe-area-inset-bottom)+1rem)] lg:ml-auto lg:w-[min(56rem,62vw)] lg:justify-center lg:gap-6 lg:px-0 lg:pt-4 lg:pr-12 lg:pb-8">
          <motion.p key={says} role="status" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="min-h-14 text-center text-xl leading-snug font-medium text-balance [text-shadow:0_2px_12px_black] lg:text-3xl">
            {says}
          </motion.p>
          {children}
          <p className="text-center text-xs text-white/65">Play chips only. They can’t be bought, and they’re worth nothing.</p>
        </div>
      </div>
    </Dialog>
  )
}

export function ChipPicker({ size, onPick, max }: { size: number; onPick: (size: number) => void; max: number }) {
  return (
    <div role="group" aria-label="Chip size" className="flex gap-1.5 lg:gap-2">
      {CHIP_SIZES.map((chips) => (
        <button key={chips} type="button" disabled={chips > max} aria-pressed={size === chips} aria-label={`${chips} chips`} onClick={() => onPick(chips)} data-size={chips} className={`chip grid size-12 place-items-center text-sm lg:size-14 lg:text-base font-extrabold transition disabled:opacity-35 ${size === chips ? '-translate-y-1.5 shadow-[0_0_0_3px_#fff,0_10px_22px_rgb(0_0_0/0.6)]' : ''}`}>
          {chips}
        </button>
      ))}
    </div>
  )
}

/** Out of chips? The house does not mind. */
export function OnTheHouse() {
  const { chips, borrow } = usePurse()
  if (!isBroke(chips)) return null
  return (
    <button type="button" onClick={borrow} className="btn btn-neon min-h-12 rounded-full px-6">
      {ON_THE_HOUSE} more, on the house
    </button>
  )
}
