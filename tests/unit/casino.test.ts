import { describe, expect, it } from 'vitest'
import { deal, double, hit, paysBack, shuffled, stand, valueOf, type Card } from '@/lib/casino/blackjack'
import { DAILY_CHIPS, isBroke, purseFor, toPurse } from '@/lib/casino/chips'
import { colorOf, OUTSIDE_IDS, outsideOf, paysOut, spin, WHEEL, type Spot } from '@/lib/casino/roulette'

const cards = (...ranks: number[]): Card[] => ranks.map((rank) => ({ rank, suit: '♠' }))
/** Dealt in turn: player, dealer, player, dealer, then whatever is drawn. */
const table = (...ranks: number[]) => deal(100, cards(...ranks))

/** The same every time, and even enough. */
function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0
    return seed / 2 ** 32
  }
}

describe('blackjack', () => {
  it('counts an ace as 11 until that is too much', () => {
    expect(valueOf(cards(1, 6))).toBe(17)
    expect(valueOf(cards(1, 6, 10))).toBe(17)
    expect(valueOf(cards(1, 1, 9))).toBe(21)
    expect(valueOf(cards(13, 12, 11))).toBe(30)
  })
  it('shuffles all 52 cards', () => {
    const deck = shuffled(seeded(1))
    expect(new Set(deck.map(({ rank, suit }) => rank + suit)).size).toBe(52)
    expect(deck).not.toEqual(shuffled(seeded(2)))
  })
  it('pays 3 to 2 for a blackjack, and gives the bet back when both have one', () => {
    const hand = table(1, 5, 13, 9)
    expect([hand.outcome, paysBack(hand)]).toEqual(['blackjack', 250])
    const both = table(1, 1, 13, 12)
    expect([both.outcome, paysBack(both)]).toEqual(['push', 100])
    expect(paysBack({ ...hand, bet: 5 })).toBe(12)
  })
  it('loses at once to the dealer’s blackjack', () => expect(table(10, 1, 9, 13).outcome).toBe('lose'))
  it('goes bust over 21, and stands by itself on 21', () => {
    expect(hit(table(10, 5, 9, 9, 5)).outcome).toBe('bust')
    expect(hit(table(10, 10, 5, 7, 6)).outcome).toBe('win')
  })
  it('has the dealer draw to 17', () => {
    const hand = stand(table(10, 10, 9, 2, 4, 10))
    expect([valueOf(hand.dealer), hand.outcome, paysBack(hand)]).toEqual([26, 'win', 200])
    expect(stand(table(10, 10, 8, 7)).outcome).toBe('win')
    expect(stand(table(10, 10, 7, 7)).outcome).toBe('push')
    expect(stand(table(10, 10, 6, 7)).outcome).toBe('lose')
  })
  it('doubles the bet for one more card', () => {
    const hand = double(table(5, 10, 6, 7, 9))
    expect([hand.player.length, hand.bet, hand.outcome, paysBack(hand)]).toEqual([3, 200, 'win', 400])
    const bust = double(table(10, 10, 6, 7, 9))
    expect([bust.bet, bust.outcome, paysBack(bust)]).toEqual([200, 'bust', 0])
  })
  it('changes nothing once it is over', () => {
    const hand = stand(table(10, 10, 8, 7))
    expect([hit(hand), stand(hand), double(hand)]).toEqual([hand, hand, hand])
  })
})

describe('roulette', () => {
  it('has every number once, 18 of each colour', () => {
    expect(new Set(WHEEL).size).toBe(37)
    expect(Object.fromEntries(['red', 'black', 'green'].map((color) => [color, WHEEL.filter((n) => colorOf(n) === color).length]))).toEqual({ red: 18, black: 18, green: 1 })
  })
  it('pays what the board says', () => {
    const bets = (...list: [Spot, number][]) => new Map(list)
    expect(paysOut(bets([17, 5]), 17)).toBe(180)
    expect(paysOut(bets(['black', 10], ['odd', 10], ['second', 10]), 17)).toBe(70)
    expect(paysOut(bets(['red', 10], ['even', 10]), 17)).toBe(0)
    expect(paysOut(new Map(OUTSIDE_IDS.map((id) => [id, 5])), 0)).toBe(0)
  })
  it('gives every bet the same small edge to the house', () => {
    for (const id of OUTSIDE_IDS) expect(WHEEL.filter(outsideOf(id).wins).length * (outsideOf(id).pays + 1), id).toBe(36)
  })
  it('lands anywhere on the wheel', () => {
    const random = seeded(7)
    expect(new Set(Array.from({ length: 2000 }, () => spin(random))).size).toBe(37)
  })
})

describe('chips', () => {
  it('come back every day, and winnings stay', () => {
    expect(purseFor(null, '2026-12-27')).toEqual({ day: '2026-12-27', chips: DAILY_CHIPS })
    expect(purseFor({ day: '2026-12-26', chips: 3 }, '2026-12-27').chips).toBe(DAILY_CHIPS)
    expect(purseFor({ day: '2026-12-26', chips: 900 }, '2026-12-27').chips).toBe(900)
    expect(purseFor({ day: '2026-12-27', chips: 3 }, '2026-12-27').chips).toBe(3)
  })
  it('are only read when they make sense', () => {
    expect(toPurse({ day: '2026-12-27', chips: 20 })).toEqual({ day: '2026-12-27', chips: 20 })
    for (const odd of [null, 'x', {}, { day: 1, chips: 1 }, { day: 'x', chips: -5 }, { day: 'x', chips: 1.5 }, { day: 'x', chips: null }]) expect(toPurse(odd)).toBeNull()
    expect([isBroke(4), isBroke(5)]).toEqual([true, false])
  })
})
