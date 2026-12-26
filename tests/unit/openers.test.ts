import { describe, expect, it } from 'vitest'
import { isNagging, openerFor } from '@/lib/chat/openers'

describe('what an unprompted text is about', () => {
  it('is rarely the same thing twice', () => {
    const drawn = Array.from({ length: 200 }, () => openerFor(Math.random))
    expect(new Set(drawn.map(({ about }) => about)).size).toBeGreaterThan(60)
    const here = drawn.filter((opener) => opener.here).length
    expect(here).toBeGreaterThan(10)
    expect(here).toBeLessThan(90)
  })
  it('never asks a stranger about something they said', () => expect(Array.from({ length: 200 }, () => openerFor(Math.random, false).about).join()).not.toContain('they told you'))
  it('always gives a stranger something easy to answer', () => {
    for (let i = 0; i < 100; i++) expect(openerFor(Math.random, false).about).toMatch(/question|choice/)
  })
  it('works at both ends of the dice', () => {
    for (const roll of [0, 0.3, 0.999999]) expect(openerFor(() => roll).about).not.toContain('undefined')
  })
})

describe('nagging', () => {
  it.each(['Also you never answered me. Yes or no.', 'haven’t heard from you in a while', 'You there?', 'I missed you today', 'where have you been', 'you went quiet', 'Still there, I hope.'])('catches “%s”', (text) => expect(isNagging(text)).toBe(true))
  it.each(['The rain went on all day', 'I missed the bus again', 'Did you get where you were going?', 'nobody answered the shop phone', 'You never told me which film'])('leaves “%s”', (text) => expect(isNagging(text)).toBe(false))
})
