'use client'

import { motion } from 'motion/react'
import { useState } from 'react'
import { usePurse } from '@/components/night/purse'
import { CasinoTable, ChipPicker, OnTheHouse } from '@/components/night/table'
import { deal, double, faceOf, hit, isRed, mayDouble, nameOf, paysBack, shuffled, stand, valueOf, type Card, type Hand, type Outcome } from '@/lib/casino/blackjack'
import { chance, isBroke } from '@/lib/casino/chips'

const SAYS: Record<Outcome, readonly string[]> = {
  blackjack: ['Blackjack! My friend, I nearly dropped the deck.', 'Blackjack. Who sent you, and why do they hate me?'],
  win: ['Yours. Take it before the house changes its mind.', 'You win, my friend. Again? No? Again.'],
  push: ['A tie. Nobody cries, nobody dances.', 'Even. Your chips go home with you.'],
  lose: ['The house takes it. The house feels terrible, I promise.', 'Mine, this time. You should have seen your face.'],
  bust: ['Too many. One card less and I’d be crying.', 'Over! I told my cousin the same thing for years.'],
}
const pick = (lines: readonly string[]) => lines[Math.floor(chance() * lines.length)]
const TITLES: Record<Outcome, string> = { blackjack: 'Blackjack', win: 'You win', push: 'A tie', lose: 'Omar wins', bust: 'Over 21' }

export function Blackjack({ onClose }: { onClose: () => void }) {
  const { chips, change } = usePurse()
  const [size, setSize] = useState(25)
  const [bet, setBet] = useState(0)
  const [hand, setHand] = useState<Hand | null>(null)
  const [says, setSays] = useState('Sit, my friend, sit. Get closer to 21 than me. That’s all there is to it.')
  const playing = hand !== null && hand.outcome === null

  const show = (next: Hand) => {
    setHand(next)
    if (!next.outcome) return
    change(paysBack(next))
    setSays(pick(SAYS[next.outcome]))
    // The same again is one tap away.
    setBet(0)
  }
  const start = (chipsDown: number) => {
    change(-chipsDown)
    setSays('Good luck. Card, or are you happy?')
    show(deal(chipsDown, shuffled(chance)))
  }
  const again = hand?.outcome ? hand.bet : 0

  return (
    <CasinoTable label="Blackjack" dealer="omar" says={says} onClose={onClose}>
      <div className="felt flex min-h-[19rem] flex-col justify-center gap-5 p-4 lg:min-h-[27rem] lg:p-7">
        {hand ? (
          <>
            <Row label="Omar" cards={hand.dealer} hidden={playing} />
            <Row label="You" cards={hand.player} />
            {hand.outcome && (
              <p className="text-center text-lg font-bold lg:text-2xl" data-testid="outcome" data-outcome={hand.outcome}>
                {TITLES[hand.outcome]}
                {paysBack(hand) > hand.bet && <span className="text-[#ffd98a]"> +{paysBack(hand) - hand.bet}</span>}
              </p>
            )}
          </>
        ) : (
          <p className="text-center text-white/75">Put some chips down to start.</p>
        )}
      </div>

      {playing ? (
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <p className="w-full text-center text-sm text-white/80">{hand.bet} chips on this hand</p>
          <button type="button" onClick={() => show(hit(hand))} className="btn btn-neon min-h-13 rounded-full px-8 text-lg">Card</button>
          <button type="button" onClick={() => show(stand(hand))} className="btn btn-plain min-h-13 rounded-full px-8 text-lg">Stop</button>
          {mayDouble(hand) && (
            <button
              type="button"
              disabled={chips < hand.bet}
              onClick={() => {
                change(-hand.bet)
                show(double(hand))
              }}
              className="btn btn-quiet min-h-13 rounded-full px-6 backdrop-blur-md"
            >
              Double
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <OnTheHouse />
          {!isBroke(chips) && (
            <>
              <ChipPicker size={size} max={chips - bet} onPick={(chosen) => { setSize(chosen); setBet(bet + chosen) }} />
              {bet > 0 && <button type="button" onClick={() => setBet(0)} className="btn btn-quiet min-h-13 rounded-full backdrop-blur-md">Take back</button>}
              {(bet > 0 || (again > 0 && again <= chips)) && (
                <button type="button" onClick={() => start(bet || again)} className="btn btn-neon min-h-13 rounded-full px-8 text-lg">
                  {bet ? `Deal for ${bet}` : `Again for ${again}`}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </CasinoTable>
  )
}

function Row({ label, cards, hidden = false }: { label: string; cards: readonly Card[]; /** The second card is face down. */ hidden?: boolean }) {
  return (
    <div className="flex items-center gap-4">
      <p className="w-14 shrink-0 text-sm font-semibold lg:w-20 lg:text-lg">
        {label}
        <span className="block text-2xl font-bold tabular-nums lg:text-4xl">{valueOf(hidden ? cards.slice(0, 1) : cards)}</span>
      </p>
      <ul aria-label={`${label === 'You' ? 'Your' : `${label}’s`} cards`} className="flex">
        {cards.map((card, index) => {
          const down = hidden && index === 1
          return (
            <motion.li
              key={`${nameOf(card)}${down}`}
              initial={{ opacity: 0, x: 80, y: -60, rotate: 14 }}
              animate={{ opacity: 1, x: 0, y: 0, rotate: 0 }}
              transition={{ duration: 0.32, delay: index < 2 ? index * 0.12 : 0 }}
              aria-label={down ? 'Face down' : nameOf(card)}
              className={`playing-card ${index ? '-ml-7 lg:-ml-8' : ''} ${down ? 'playing-card-back' : isRed(card) ? 'text-[#c02638]' : 'text-[#1c1a22]'}`}
            >
              {!down && (
                <span aria-hidden>
                  <span className="absolute top-1.5 left-2 text-center text-lg leading-[1.05] font-bold lg:text-2xl lg:leading-[1.05]">
                    {faceOf(card)}
                    <br />
                    {card.suit}
                  </span>
                  <span className="absolute right-2 bottom-1 text-4xl lg:text-6xl">{card.suit}</span>
                </span>
              )}
            </motion.li>
          )
        })}
      </ul>
    </div>
  )
}
