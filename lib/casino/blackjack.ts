/** Blackjack against the house: a fresh deck every hand, the dealer stands on 17, a blackjack pays 3 to 2. No splitting. */
export const SUITS = ['♠', '♥', '♦', '♣'] as const
export type Card = { /** 1 is an ace, 11 to 13 are the faces. */ rank: number; suit: (typeof SUITS)[number] }
export type Outcome = 'blackjack' | 'win' | 'push' | 'lose' | 'bust'
export type Hand = { deck: readonly Card[]; player: readonly Card[]; dealer: readonly Card[]; bet: number; /** Null while it is being played. */ outcome: Outcome | null }

export const isRed = ({ suit }: Card) => suit === '♥' || suit === '♦'
const FACES: Record<number, string> = { 1: 'A', 11: 'J', 12: 'Q', 13: 'K' }
export const faceOf = ({ rank }: Card) => FACES[rank] ?? String(rank)
const NAMES: Record<string, string> = { '♠': 'spades', '♥': 'hearts', '♦': 'diamonds', '♣': 'clubs' }
const LONG: Record<number, string> = { 1: 'ace', 11: 'jack', 12: 'queen', 13: 'king' }
export const nameOf = (card: Card) => `${LONG[card.rank] ?? card.rank} of ${NAMES[card.suit]}`

export function shuffled(random: () => number): Card[] {
  const deck = SUITS.flatMap((suit) => Array.from({ length: 13 }, (_, index): Card => ({ rank: index + 1, suit })))
  for (let last = deck.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1))
    ;[deck[last], deck[other]] = [deck[other], deck[last]]
  }
  return deck
}

export function valueOf(cards: readonly Card[]): number {
  const low = cards.reduce((sum, { rank }) => sum + Math.min(rank, 10), 0)
  return cards.some(({ rank }) => rank === 1) && low + 10 <= 21 ? low + 10 : low
}
const isBlackjack = (cards: readonly Card[]) => cards.length === 2 && valueOf(cards) === 21

export function deal(bet: number, deck: readonly Card[]): Hand {
  const [a, b, c, d, ...rest] = deck
  const hand: Hand = { deck: rest, player: [a, c], dealer: [b, d], bet, outcome: null }
  const [mine, theirs] = [isBlackjack(hand.player), isBlackjack(hand.dealer)]
  return mine || theirs ? { ...hand, outcome: mine && theirs ? 'push' : mine ? 'blackjack' : 'lose' } : hand
}

export function hit(hand: Hand): Hand {
  if (hand.outcome) return hand
  const [card, ...deck] = hand.deck
  const next = { ...hand, deck, player: [...hand.player, card] }
  const value = valueOf(next.player)
  return value > 21 ? { ...next, outcome: 'bust' } : value === 21 ? stand(next) : next
}

export function stand(hand: Hand): Hand {
  if (hand.outcome) return hand
  const dealer = [...hand.dealer]
  const deck = [...hand.deck]
  while (valueOf(dealer) < 17) dealer.push(deck.shift()!)
  const [mine, theirs] = [valueOf(hand.player), valueOf(dealer)]
  return { ...hand, deck, dealer, outcome: theirs > 21 || mine > theirs ? 'win' : mine === theirs ? 'push' : 'lose' }
}

export const mayDouble = (hand: Hand) => !hand.outcome && hand.player.length === 2
/** Twice the bet, one more card, and that is it. */
export const double = (hand: Hand): Hand => (mayDouble(hand) ? stand(hit({ ...hand, bet: hand.bet * 2 })) : hand)

/** What comes back across the table, the bet included. */
export function paysBack({ outcome, bet }: Hand): number {
  if (outcome === 'blackjack') return bet + Math.floor(bet * 1.5)
  if (outcome === 'win') return bet * 2
  return outcome === 'push' ? bet : 0
}
