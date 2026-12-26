'use client'

import { AnimatePresence, motion } from 'motion/react'
import Image from 'next/image'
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
          className="age-gate pad-top pad-bottom absolute inset-0 z-[80] flex flex-col items-center justify-end px-7 text-center lg:justify-center"
        >
          <Image src="/media/places/road.webp" alt="" fill priority sizes="100vw" className="-z-10 object-cover" />
          <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-ink via-ink/75 to-ink/30 lg:bg-ink/55 lg:bg-none" />
          <div className="flex w-full flex-1 flex-col lg:max-w-md lg:flex-none lg:rounded-2xl lg:border lg:border-line lg:bg-card lg:p-8">
          {declined ? (
            <div className="my-auto lg:my-4">
              <h2 id="gate-title" className="text-2xl font-bold">
                Then this isn’t for you
              </h2>
              <p className="mt-3 text-muted">Thanks for being straight with us. You can close this page.</p>
            </div>
          ) : (
            <>
              <div className="my-auto lg:my-4">
                <p className="text-lg font-bold">Spirits.world</p>
                <h2 id="gate-title" className="mt-3 text-4xl leading-tight font-bold">
                  For adults, 18+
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
          </div>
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
      <h2 id="locked-title" className="text-2xl font-bold">
        Lights off
      </h2>
      <p className="mt-3 text-balance text-muted">{me.locked}</p>
    </div>
  )
}
