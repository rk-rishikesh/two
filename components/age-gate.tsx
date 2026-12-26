'use client'

import { AnimatePresence, motion } from 'motion/react'
import { useLayoutEffect, useRef, useState } from 'react'
import { useSWRConfig } from 'swr'
import { startSession } from '@/lib/client/api'
import { ME, useMe } from '@/lib/client/data'
import { ageStore } from '@/lib/client/stores'

export function AgeGate() {
  const confirmed = ageStore.use() !== ''
  const { mutate } = useSWRConfig()
  const [declined, setDeclined] = useState(false)
  const dialog = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const root = document.documentElement
    // The inline script set this before hydration, and React may have taken it off again.
    if (ageStore.get() !== '') root.dataset.age ??= 'ok'
    else dialog.current?.focus({ preventScroll: true })
  }, [])

  const enter = () => {
    document.documentElement.dataset.age = 'entered'
    ageStore.set(new Date().toISOString())
    // The deck is already usable. This finishes while they look at the first card.
    startSession().then((me) => mutate(ME, me, { revalidate: false }), () => {})
  }

  return (
    <AnimatePresence initial={false}>
      {!confirmed && (
        <motion.div
          key="gate"
          ref={dialog}
          role="dialog"
          aria-modal="true"
          aria-labelledby="gate-title"
          tabIndex={-1}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
          className="age-gate pad-top pad-bottom absolute inset-0 z-[80] flex flex-col items-center justify-end bg-gradient-to-b from-black/45 via-black/70 to-black px-7 text-center"
        >
          {declined ? (
            <div className="my-auto">
              <h2 id="gate-title" className="font-sign text-4xl font-bold">
                Then this isn’t for you
              </h2>
              <p className="mt-3 text-muted">Thanks for being straight with us. You can close this page.</p>
            </div>
          ) : (
            <>
              <div className="my-auto">
                <p className="font-sign text-xl font-semibold tracking-[0.2em] text-white/85">SPIRITS.WORLD</p>
                <h2 id="gate-title" className="neon mt-2 animate-flicker font-tube text-[7rem] leading-none font-bold">
                  18+
                </h2>
                <p className="mx-auto mt-5 max-w-[17rem] text-[1.0625rem] leading-snug text-balance text-white/90">
                  Everyone in here is an AI character, and all of them are adults. You need to be one too.
                </p>
              </div>
              <button type="button" onClick={enter} className="btn btn-lit w-full text-lg">
                I’m 18+. Enter Spirits.world
              </button>
              <button type="button" onClick={() => setDeclined(true)} className="btn mt-1 w-full text-muted">
                I’m under 18
              </button>
              <p className="mt-2 text-xs leading-relaxed text-balance text-muted">
                Replies come from third-party AI models. Leave out anything that could identify you.
              </p>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Shown when the server has closed the account. There is nothing to press on purpose. */
export function LockedScreen() {
  const { data: me } = useMe()
  if (!me?.locked) return null
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="locked-title" className="absolute inset-0 z-[85] flex flex-col items-center justify-center bg-ink px-8 text-center">
      <h2 id="locked-title" className="font-sign text-4xl font-bold">
        Lights off
      </h2>
      <p className="mt-3 text-balance text-muted">{me.locked}</p>
    </div>
  )
}
