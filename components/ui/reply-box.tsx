'use client'

import { ArrowUp } from 'lucide-react'
import { useState } from 'react'

export function ReplyBox({ placeholder, suggestions, onSend }: { placeholder: string; suggestions: string[]; onSend: (text: string) => void }) {
  const [text, setText] = useState('')
  return (
    <>
      <div className="mb-2.5 flex flex-wrap justify-center gap-2">
        {suggestions.map((line) => (
          <button key={line} type="button" onClick={() => onSend(line)} className="glass min-h-9 rounded-full px-3.5 py-1.5 text-sm font-semibold">
            {line}
          </button>
        ))}
      </div>
      <form
        className="glass flex items-center gap-2 rounded-full p-1.5 pl-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (text.trim()) onSend(text.trim())
        }}
      >
        <input
          autoFocus
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          maxLength={500}
          enterKeyHint="send"
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-white/65"
        />
        <button type="submit" disabled={!text.trim()} aria-label="Send" className="grid size-10 place-items-center rounded-full bg-white text-ink disabled:opacity-40">
          <ArrowUp aria-hidden className="size-5" strokeWidth={2.6} />
        </button>
      </form>
    </>
  )
}
