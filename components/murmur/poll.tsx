'use client'

import { Check } from 'lucide-react'
import { motion } from 'motion/react'
import { useState } from 'react'
import { useCast } from '@/components/murmur/faces'
import { useOverlays } from '@/components/overlays'
import { ApiFailure } from '@/lib/client/api'
import { useTown } from '@/lib/client/data'
import { useNow } from '@/lib/client/time'
import { listOf } from '@/lib/list-of'
import { sinceSix, townTime } from '@/lib/town'
import type { TwistDto } from '@/lib/types'

/** The town votes, and at seven it has to be done. */
export function Poll({ twist, wide }: { twist: TwistDto; /** Next to each other, where there is room. */ wide?: boolean }) {
  const { vote } = useTown()
  const { open, toast } = useOverlays()
  const [busy, setBusy] = useState(false)
  const evening = sinceSix(townTime(new Date(useNow())).hour) >= sinceSix(19)
  const names = listOf(useCast()(twist.about).map(({ name }) => name))
  const { ask, choices, mine, shares, decided, sceneId } = twist
  const cast = async (choice: number) => {
    setBusy(true)
    try {
      await vote(choice)
      navigator.vibrate?.(14)
    } catch (error) {
      toast(error instanceof ApiFailure ? error.message : 'That didn’t go through. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section aria-label="You decide" className="mt-4">
      <p className="font-semibold">{ask}</p>
      <div className={`mt-2.5 flex flex-col gap-2 ${wide ? 'lg:flex-row' : ''}`}>
        {choices.map((choice, index) => {
          const isMine = mine === index
          return (
            <button
              key={choice}
              type="button"
              disabled={busy || !twist.open}
              aria-pressed={isMine}
              onClick={() => void cast(index)}
              className={`relative flex min-h-13 items-center gap-3 overflow-hidden rounded-2xl border px-4 py-2.5 backdrop-blur-md ${wide ? 'lg:min-h-20 lg:flex-1 lg:px-5 lg:text-lg' : ''} text-left leading-snug font-semibold transition-colors ${isMine || decided === index ? 'border-lit' : 'border-transparent bg-white/14 enabled:hover:border-lit enabled:hover:bg-lit/20'}`}
            >
              {shares && <motion.span aria-hidden className={`absolute inset-y-0 left-0 ${isMine || decided === index ? 'bg-lit/35' : 'bg-white/12'}`} initial={{ width: 0 }} animate={{ width: `${shares[index]}%` }} transition={{ duration: 0.7, ease: 'easeOut' }} />}
              <span className="relative min-w-0 flex-1">{choice}</span>
              {isMine && <Check aria-hidden className="relative size-5 shrink-0 text-lit" strokeWidth={3} />}
              {shares && <span className="relative tabular-nums">{shares[index]}%</span>}
            </button>
          )
        })}
      </div>
      <p role="status" className="mt-2.5 text-[0.9375rem] leading-snug text-white/70">
        {decided !== null
          ? `The town has decided: “${choices[decided]}”.`
          : !twist.open
            ? 'Voting has closed. It is happening tonight.'
            : mine === null
              ? `Voting closes ${evening ? 'later tonight' : 'around 7 this evening'}. Then ${names} have to do it.`
              : `You have voted, and can still change it. ${names} find out ${evening ? 'later tonight' : 'around 7 this evening'}.`}
      </p>
      {sceneId && (
        <button type="button" onClick={() => open({ kind: 'scene', id: sceneId })} className="btn btn-lit mt-3 w-full sm:w-auto">
          See how it went
        </button>
      )}
    </section>
  )
}
