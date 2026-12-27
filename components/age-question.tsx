'use client'

import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useAgeQuestion } from '@/lib/client/age'
import { adultStore } from '@/lib/client/stores'

/** Asked once, when somebody first starts a chat. A real modal, because it can come up over any other window. */
export function AgeQuestion() {
  const question = useAgeQuestion()
  const isMinor = adultStore.use() === 'no'
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (question) dialog.current?.showModal()
    else dialog.current?.close()
  }, [question])

  const leave = () => question?.answer(false)
  return (
    <dialog
      ref={dialog}
      aria-labelledby="age-title"
      onCancel={(event) => {
        event.preventDefault()
        leave()
      }}
      className="m-auto lg:mr-6 w-[min(25rem,calc(100%-2rem))] rounded-2xl border border-line bg-card p-6 text-fg backdrop:bg-black/70"
    >
      {question && (
        <>
          <div className="flex items-start justify-between gap-4">
            <h2 id="age-title" className="text-xl leading-tight font-bold text-balance">
              {isMinor ? 'Chats stay closed for you' : 'Are you 18 or over?'}
            </h2>
            <button type="button" onClick={leave} aria-label="Not now" className="-mt-2.5 -mr-2.5 grid size-11 shrink-0 place-items-center rounded-full">
              <X aria-hidden className="size-5" />
            </button>
          </div>
          {isMinor ? (
            <>
              <p className="mt-2 leading-relaxed text-muted">They’re for adults. The town and The Weekly Case are still yours, and you can read Murmur.</p>
              <button type="button" onClick={leave} className="btn btn-quiet mt-5 w-full">
                Back to town
              </button>
            </>
          ) : (
            <>
              <p className="mt-2 leading-relaxed text-muted">Chats and After Dark are for adults, and After Dark can turn romantic. We only ask this once.</p>
              <div className="mt-5 flex flex-col gap-2">
                <button type="button" onClick={() => question.answer(true)} className="btn btn-lit w-full">
                  Yes, I’m 18 or over
                </button>
                <button type="button" onClick={() => adultStore.set('no')} className="btn btn-quiet w-full">
                  No, I’m under 18
                </button>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-muted">Replies come from third-party AI models. Leave out anything that could identify you.</p>
            </>
          )}
        </>
      )}
    </dialog>
  )
}
