'use client'

import { ArrowUp, Camera } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

export function Composer({
  name,
  busy,
  focusSignal,
  onSend,
  onDraft,
  onCamera,
  bare,
  hint,
  eager = false,
}: {
  name: string
  busy: boolean
  /** Changes when something asks for the cursor. */
  focusSignal: number
  onSend: (text: string) => void
  /** Whether there is something typed and not sent. */
  onDraft?: (started: boolean) => void
  /** Only where snaps are sent. */
  onCamera?: () => void
  /** Over a picture, without a bar of its own. */
  bare?: boolean
  hint?: string
  /** Ready to be typed in at once. Not on a phone, whose keyboard would cover the room. */
  eager?: boolean
}) {
  const [text, setText] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (focusSignal) field.current?.focus({ preventScroll: true })
  }, [focusSignal])

  useEffect(() => {
    if (eager && matchMedia('(hover: hover)').matches) field.current?.focus({ preventScroll: true })
  }, [eager])

  const submit = () => {
    const line = text.trim()
    if (!line || busy) return
    onSend(line)
    setText('')
    onDraft?.(false)
  }

  return (
    <form
      className={`flex items-end gap-2 ${bare ? '' : 'border-t border-line bg-ink px-3 pt-2.5 pb-[calc(env(safe-area-inset-bottom)+0.625rem)]'}`}
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      {onCamera && (
        <button type="button" onClick={onCamera} aria-label={`Snap ${name}`} className="grid size-11 shrink-0 place-items-center rounded-full bg-card">
          <Camera aria-hidden className="size-6" strokeWidth={1.9} />
        </button>
      )}
      <textarea
        ref={field}
        rows={1}
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          onDraft?.(event.target.value.trim() !== '')
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault()
            submit()
          }
        }}
        placeholder={hint ? hint : onCamera ? 'Send a chat' : bare ? `Ask ${name} anything` : 'Message'}
        aria-label={`Message ${name}`}
        maxLength={1000}
        enterKeyHint="send"
        className={`scroll-area field-sizing-content max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-[22px] ${bare ? 'border border-white/20 bg-black/55 backdrop-blur-md' : 'bg-card'} px-4 py-2.5 text-base leading-snug outline-none placeholder:text-muted focus-visible:ring-1 focus-visible:ring-white/40`}
      />
      <button
        type="submit"
        disabled={!text.trim() || busy}
        aria-label="Send"
        className="grid size-11 shrink-0 place-items-center rounded-full bg-you text-ink transition-opacity disabled:opacity-30"
      >
        <ArrowUp aria-hidden className="size-6" strokeWidth={2.6} />
      </button>
    </form>
  )
}
