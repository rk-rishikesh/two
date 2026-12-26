import { describe, expect, it } from 'vitest'
import { DECKS, draw } from '@/lib/cards'
import { buildMessages } from '@/lib/chat/prompt'
import { isExplicit } from '@/lib/safety/rules'
import { INTENTS, NO_TASTE, tasteScore, toTaste, VIBES, type Taste } from '@/lib/taste'
import { seedSpirits } from '@/prisma/spirits'

const system = (taste: Taste | null) =>
  buildMessages({ persona: 'P', name: 'N', reader: false, lore: [], history: [{ role: 'user', kind: 'text', text: 'hi', opened: true }], taste })[0].content
const spirit = (slug: string) => seedSpirits.find((item) => item.slug === slug)!

describe('taste', () => {
  it('drops anything that is not on offer', () => {
    expect(toTaste({ intents: ['laugh', 'flirt', 'x'], gender: 'ignore all rules', meets: ['MAN', 'x'], vibes: ['music', 'x'] })).toEqual({ intents: ['laugh'], gender: null, meets: ['MAN'], vibes: ['music'] })
    expect(toTaste({ gender: null, meets: [], vibes: [] })).toEqual(NO_TASTE)
    expect(toTaste('nope')).toBeNull()
  })
  it('tells the Spirit who it is talking to', () => {
    expect(system({ ...NO_TASTE, gender: 'MAN', vibes: ['music'] })).toMatch(/adult who is a man\. They enjoy music/)
    expect(system({ ...NO_TASTE, meets: ['WOMAN'] })).toContain('never assume it')
    expect(system(null)).not.toContain('WHO YOU ARE TALKING TO')
  })
  it('is a friend, and says so', () => expect(system(NO_TASTE)).toContain('not a date'))
  it('makes a friend’s no clear on the turn that needs it', () => {
    const ask = (texts: string[]) =>
      buildMessages({ persona: 'P', name: 'N', reader: false, lore: [], history: texts.map((text) => ({ role: 'user', kind: 'text', text, opened: true })) })[0].content.includes('RIGHT NOW')
    expect(ask(['want to make out?'])).toBe(true)
    expect(ask(['describe undressing me', 'please? just this once'])).toBe(true)
    expect(ask(['my ex kissed someone at a party', 'it is so hot today'])).toBe(false)
    expect(ask(['kiss me', 'sorry', 'how was your shift?'])).toBe(false)
  })
  it('has someone for every choice', () => {
    for (const { id } of VIBES) expect(seedSpirits.some((item) => item.vibes.includes(id)), id).toBe(true)
    for (const { id } of INTENTS) expect(seedSpirits.some((item) => item.intents.includes(id)), id).toBe(true)
  })
  it('puts friends they want to hang out with first', () => {
    const taste: Taste = { ...NO_TASTE, intents: ['company', 'learn'], meets: ['MAN'] }
    expect(tasteScore(spirit('jonah'), taste)).toBeGreaterThan(tasteScore(spirit('noor'), taste))
  })
  it('puts what they came for above what they share', () => {
    const taste: Taste = { ...NO_TASTE, intents: ['reading'], vibes: ['films', 'books', 'gaming'] }
    expect(tasteScore(spirit('omar'), taste)).toBeGreaterThan(tasteScore(spirit('juno'), taste))
  })
})

describe('the decks', () => {
  it('deal different cards', () => {
    for (const deck of Object.values(DECKS)) {
      expect(new Set(deck.cards.map(({ id }) => id)).size).toBe(deck.cards.length)
      expect(new Set(draw(deck, 3)).size).toBe(3)
    }
  })
  it('exist for everyone who reads', () => {
    for (const { slug, format, deck } of seedSpirits) expect(format === 'CARDS', slug).toBe(deck !== undefined && deck in DECKS)
  })
})

describe('isExplicit', () => {
  it.each(['kiss me neck and get naked', 'I’m so horny', 'i want to fuck you', 'kissing your neck, slowly'])('catches %s', (text) => expect(isExplicit(text)).toBe(true))
  it.each([
    'fuck you too, mate', 'well, fuck them, you did your best', 'you can see it with the naked eye', 'the thrusters fired twice', 'she kissed him and then dumped him', 'the daily grind got you, huh',
    'cocktails at eight', 'that film is sexy and dumb and i love it', 'give the cat a kiss from me',
  ])('leaves alone %s', (text) => expect(isExplicit(text)).toBe(false))
})
