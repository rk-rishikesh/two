'use client'

import { motion } from 'motion/react'
import { SmilePlus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { acted } from '@/components/thread/acted'
import { SaveButton, useLongPress } from '@/components/thread/message'
import { Avatar } from '@/components/ui/avatar'
import { partsOf } from '@/lib/chat/parts'
import { REACTIONS, type Reaction } from '@/lib/reactions'
import type { ChatFormat, MessageDto, PublicSpirit } from '@/lib/types'

type Role = MessageDto['role']

/**
 * A run of messages from one side, in the chats that are kept. Texts get bubbles and a face. At
 * the card table people just talk, so their words sit on the page and yours are the note.
 */
export function Turn({ role, spirit, format, children }: { role: Role; spirit: PublicSpirit; format: ChatFormat; children: ReactNode }) {
  const mine = role === 'user'
  return (
    <section className={`mt-4 flex items-end gap-2 px-3 ${mine ? 'justify-end' : ''}`} data-role={role}>
      <h3 className="sr-only">{mine ? 'Me' : spirit.name}</h3>
      {!mine && format === 'MESSENGER' && <Avatar spirit={spirit} size={30} />}
      <div className={`flex min-w-0 flex-col gap-1 ${mine ? 'max-w-[82%] items-end' : 'flex-1 items-start'}`}>{children}</div>
    </section>
  )
}

export function Bubble({ role, format, testId, children }: { role: Role; format: ChatFormat; testId?: string; children: ReactNode }) {
  const look =
    format === 'CARDS'
      ? role === 'user'
        ? 'rounded-2xl border border-white/20 px-3.5 py-2 text-white/85'
        : 'px-2 py-1 text-[1.125rem] leading-relaxed'
      : role === 'user'
        ? 'rounded-[20px] rounded-br-md bg-[#2f6bff] px-3.5 py-2'
        : 'rounded-[20px] rounded-bl-md bg-raised px-3.5 py-2'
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
  format: ChatFormat
  onSave: (saved: boolean) => void
  onReact: (reaction: Reaction | null) => void
}) {
  const [picking, setPicking] = useState(false)
  const canReact = format === 'MESSENGER' && message.role === 'spirit'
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
          {message.role === 'spirit' ? acted(parts.at(-1)!) : parts.at(-1)}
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
