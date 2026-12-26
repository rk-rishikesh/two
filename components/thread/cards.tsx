'use client'

import { motion } from 'motion/react'
import { cardsOf, type Card, type Deck } from '@/lib/cards'
import type { MessageDto, PublicSpirit } from '@/lib/types'

/** Cards laid out in the thread. One tap turns them all, left to right. */
export function CardSpread({
  message,
  spirit,
  deck,
  onTurn,
  onAsk,
}: {
  message: MessageDto
  spirit: PublicSpirit
  deck: Deck
  onTurn: () => void
  /** Missing once the conversation has moved on. */
  onAsk?: (text: string) => void
}) {
  const cards = cardsOf(deck, message.cards)
  const single = cards.length === 1
  const { opened } = message
  return (
    <div className="w-full py-2">
      <p className="mb-2.5 px-2 text-sm font-semibold" style={{ color: spirit.accent }}>
        {single ? deck.daily : deck.spread}
      </p>
      <div className={`relative grid gap-2.5 ${single ? 'mx-auto w-44' : 'mx-auto max-w-md grid-cols-3'}`}>
        {cards.map((card, index) => (
          <figure key={card.id} className="min-w-0">
            <Flip card={card} spirit={spirit} opened={opened} index={index} big={single} />
            <figcaption className="mt-2 text-center">
              {!single && <span className="block text-xs text-muted">{deck.positions[index]}</span>}
              {opened && (
                <>
                  <span className={`block leading-tight font-bold ${single ? 'text-lg' : 'text-[0.9375rem]'}`}>{card.name}</span>
                  <span className={`mt-1 block leading-snug text-muted ${single ? 'text-[0.9375rem]' : 'text-xs'}`}>{card.line}</span>
                </>
              )}
            </figcaption>
          </figure>
        ))}
        {!opened && <button type="button" onClick={onTurn} aria-label={single ? 'Turn over the card' : 'Turn over the cards'} className="absolute inset-0 rounded-xl" />}
      </div>
      {!opened && <p className="mt-3 text-center text-sm text-muted">{single ? 'Tap to turn it over' : 'Tap to turn them over'}</p>}
      {opened && onAsk && (
        <div className="mt-4 text-center">
          <button type="button" onClick={() => onAsk(single ? deck.ask.one : deck.ask.many)} className="btn btn-quiet min-h-10 text-sm">
            Ask {spirit.name} what {single ? 'it means' : 'they mean'}
          </button>
        </div>
      )}
    </div>
  )
}

const FACE = 'absolute inset-0 grid place-items-center overflow-hidden rounded-xl border backface-hidden'

function Flip({ card, spirit, opened, index, big }: { card: Card; spirit: PublicSpirit; opened: boolean; index: number; big: boolean }) {
  const { accent, accentAlt } = spirit
  return (
    <div className="aspect-[5/8] [perspective:900px]">
      <motion.div
        className="relative size-full transform-3d"
        initial={false}
        animate={{ rotateY: opened ? 180 : 0 }}
        transition={{ duration: 0.55, delay: opened ? index * 0.18 : 0, ease: [0.3, 0.1, 0.2, 1] }}
      >
        <div className={FACE} style={{ borderColor: `color-mix(in srgb, ${accent} 55%, transparent)`, background: `color-mix(in srgb, ${accent} 12%, #101018)` }}>
          <svg aria-hidden viewBox="0 0 50 80" className="size-full" fill="none" stroke={accent} strokeWidth="0.6">
            <rect x="4" y="4" width="42" height="72" rx="4" strokeOpacity="0.6" />
            <circle cx="25" cy="40" r="13" strokeOpacity="0.8" />
            <circle cx="25" cy="40" r="9" stroke={accentAlt} />
            {Array.from({ length: 12 }, (_, ray) => (
              <path key={ray} d="M25 24V17" transform={`rotate(${ray * 30} 25 40)`} strokeOpacity={ray % 2 ? 0.45 : 0.9} />
            ))}
          </svg>
        </div>
        <div
          className={`${FACE} rotate-y-180`}
          style={{ borderColor: accent, background: `radial-gradient(90% 60% at 50% 38%, color-mix(in srgb, ${accent} 34%, #14141c), #101018)`, boxShadow: `0 0 24px color-mix(in srgb, ${accent} 25%, transparent)` }}
        >
          <span aria-hidden className={`leading-none font-bold ${big ? 'text-7xl' : 'text-4xl'}`} style={{ color: `color-mix(in srgb, ${accent} 45%, white)` }}>
            {card.glyph}
          </span>
          <span aria-hidden className="absolute inset-1.5 rounded-lg border" style={{ borderColor: `color-mix(in srgb, ${accentAlt} 45%, transparent)` }} />
        </div>
      </motion.div>
    </div>
  )
}
