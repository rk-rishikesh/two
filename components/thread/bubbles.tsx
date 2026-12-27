'use client'

import { motion } from 'motion/react'
import { SmilePlus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { acted } from '@/components/thread/acted'
import { SaveButton, useLongPress } from '@/components/thread/message'
import { partsOf } from '@/lib/chat/parts'
import { REACTIONS, type Reaction } from '@/lib/reactions'
import type { ChatFormat, MessageDto, PublicSpirit } from '@/lib/types'

type Role = MessageDto['role']
/** NIGHT is a date: no bubbles, what they say stands large in the room. */
export type Look = ChatFormat | 'NIGHT'

/**
 * A run of messages from one side, in the chats that are kept. Texts get bubbles. The face is behind them. At
 * the card table people just talk, so their words sit on the page and yours are the note.
 */
export function Turn({ role, spirit, children }: { role: Role; spirit: PublicSpirit; children: ReactNode }) {
  const mine = role === 'user'
  return (
    <section className={`mt-4 flex items-end gap-2 px-3 ${mine ? 'justify-end' : ''}`} data-role={role}>
      <h3 className="sr-only">{mine ? 'Me' : spirit.name}</h3>
      <div className={`flex min-w-0 flex-col gap-1 ${mine ? 'max-w-[82%] items-end' : 'flex-1 items-start'}`}>{children}</div>
    </section>
  )
}

export function Bubble({ role, format, testId, children }: { role: Role; format: Look; testId?: string; children: ReactNode }) {
  const look =
    format === 'CARDS'
      ? role === 'user'
        ? 'rounded-[20px] rounded-br-md bg-[#f3ead8] px-4 py-2.5 text-[#1c1812]'
        : 'px-2 py-1 text-[1.1875rem] leading-relaxed [text-shadow:0_1px_8px_black]'
      : role === 'user'
        ? 'rounded-[20px] rounded-br-md bg-[#f3ead8] px-4 py-2.5 text-[#1c1812]'
        : 'rounded-[20px] rounded-bl-md bg-black/60 px-4 py-2.5 backdrop-blur-md'
  if (format === 'NIGHT') {
    return (
      <p data-testid={testId} className={`said-line min-w-0 leading-snug break-words whitespace-pre-wrap [text-shadow:0_2px_14px_black] ${role === 'user' ? 'text-right text-[#f6d5ca]' : ''}`}>
        {children}
      </p>
    )
  }
  return (
    <p data-testid={testId} className={`min-w-0 text-[1.0625rem] leading-snug break-words whitespace-pre-wrap ${look}`}>
      {children}
    </p>
  )
}

export function TextBubble({
  message,
  format,
  onSave,
  onReact,
}: {
  message: MessageDto
  format: Look
  onSave: (saved: boolean) => void
  onReact: (reaction: Reaction | null) => void
}) {
  const [picking, setPicking] = useState(false)
  const canReact = format !== 'CARDS' && message.role === 'spirit'
  const press = useLongPress(() => (canReact ? setPicking(true) : onSave(!message.saved)))
  const save = <SaveButton saved={message.saved} onSave={onSave} />
  // Several texts in a row are one message underneath, so reacting and saving sit on the last.
  const parts = canReact ? partsOf(message.text ?? '') : [message.text ?? '']
  return (
    <div
      {...press}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setPicking(false)
      }}
      className={`flex max-w-full flex-col items-start gap-1 pointer-coarse:select-none ${message.reaction ? 'mb-3' : ''}`}
    >
      {parts.slice(0, -1).map((part, index) => (
        <Bubble key={index} role={message.role} format={format}>
          {acted(part)}
        </Bubble>
      ))}
      <div className="relative flex max-w-full items-center gap-0.5">
      {message.role === 'user' && save}
      <div className="relative min-w-0">
        <Bubble role={message.role} format={format}>
          {message.role === 'spirit' || format === 'NIGHT' ? acted(parts.at(-1)!) : parts.at(-1)}
        </Bubble>
        {message.reaction && (
          <button
            type="button"
            onClick={() => onReact(null)}
            aria-label={`You reacted ${message.reaction}. Take it back`}
            className="absolute -right-1 -bottom-3.5 grid h-7 min-w-8 place-items-center rounded-full border-2 border-ink bg-raised px-1 text-sm"
          >
            {message.reaction}
          </button>
        )}
      </div>
      {canReact ? (
        <button
          type="button"
          onClick={() => setPicking(!picking)}
          aria-expanded={picking}
          aria-label="React or save"
          className={`grid size-9 shrink-0 place-items-center rounded-full ${message.saved ? 'text-streak' : 'text-white/45 hover:text-white'}`}
        >
          <SmilePlus aria-hidden className="size-[1.125rem]" />
        </button>
      ) : (
        message.role === 'spirit' && save
      )}
      {picking && (
        <>
          <button type="button" tabIndex={-1} aria-hidden onClick={() => setPicking(false)} className="fixed inset-0 z-10 cursor-default" />
          <motion.div
            role="group"
            aria-label="React"
            initial={{ opacity: 0, scale: 0.9, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.12 }}
            className="absolute bottom-full left-0 z-20 mb-1 flex origin-bottom-left items-center rounded-full border border-line bg-raised p-1 shadow-xl"
          >
            {REACTIONS.map((reaction) => (
              <button
                key={reaction}
                type="button"
                aria-pressed={message.reaction === reaction}
                aria-label={`React ${reaction}`}
                onClick={() => {
                  setPicking(false)
                  onReact(message.reaction === reaction ? null : reaction)
                }}
                className={`grid size-10 place-items-center rounded-full text-xl ${message.reaction === reaction ? 'bg-white/15' : ''}`}
              >
                {reaction}
              </button>
            ))}
            <span aria-hidden className="mx-0.5 h-6 w-px bg-line" />
            <SaveButton
              saved={message.saved}
              onSave={(saved) => {
                setPicking(false)
                onSave(saved)
              }}
            />
          </motion.div>
        </>
      )}
      </div>
    </div>
  )
}
