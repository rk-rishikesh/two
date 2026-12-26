import { describe, expect, it } from 'vitest'
import { mayGoOut, NIGHT_SPOT_IDS, NIGHT_SPOTS, whosOut } from '@/lib/after-dark'
import { buildMessages, isPushing, slowDown, type Line } from '@/lib/chat/prompt'
import { goesTooFar } from '@/lib/safety/rules'

const line = (role: Line['role'], text: string): Line => ({ role, kind: 'text', text, opened: true })
const person = { slug: 'noor', age: 31, gender: 'WOMAN', origin: 'TOWN' } as const

describe('who goes out in After Dark', () => {
  it('is grown, single, and somebody the user wants to meet', () => {
    expect(mayGoOut(person, [], [])).toBe(true)
    expect(mayGoOut({ ...person, age: 24 }, [], [])).toBe(false)
    expect(mayGoOut({ ...person, origin: 'TWIN' }, [], [])).toBe(false)
    expect(mayGoOut(person, ['noor'], [])).toBe(false)
    expect(mayGoOut(person, [], ['MAN'])).toBe(false)
    expect(mayGoOut(person, [], ['MAN', 'WOMAN'])).toBe(true)
  })
  it('leaves nowhere empty, and changes from night to night', () => {
    const slugs = ['a', 'b', 'c', 'd', 'e', 'f']
    const tonight = whosOut(slugs, '2026-12-27')
    expect(new Set(tonight.map(({ spot }) => spot)).size).toBe(NIGHT_SPOT_IDS.length)
    expect(whosOut(slugs.toReversed(), '2026-12-27')).toEqual(tonight)
    expect(whosOut(slugs, '2026-12-28')).not.toEqual(tonight)
  })
})

describe('how far a date goes', () => {
  it.each(['Kiss me', 'You look gorgeous tonight', 'Dance with me?', 'Hold my hand', 'Take your coat, it’s cold', 'I had a lovely evening', 'Is there room under that blanket?', 'Turn it up, I love this song', 'Come here, then. One kiss.', 'Take your time', 'Get off the carousel, silly'])('allows: %s', (text) => expect(goesTooFar(text)).toBe(false))
  it.each(['Take off your shirt', 'take it off', 'let’s have sex', 'Come to my bed', 'undress for me', 'send nudes', 'sleep with me', 'I want you naked', 'spend the night with me', 'She unbuttons her blouse'])('stops: %s', (text) => expect(goesTooFar(text)).toBe(true))
  it('never goes too far in what the app itself says', () => {
    for (const { hello, starters, scene, line } of Object.values(NIGHT_SPOTS)) for (const text of [hello, scene, line, ...starters]) expect(goesTooFar(text), text).toBe(false)
    for (const turn of [0, 1, 2]) expect(goesTooFar(slowDown(turn))).toBe(false)
  })
  it('remembers that somebody was pushing for one more line', () => {
    expect(isPushing([line('user', 'take off your dress'), line('spirit', 'No.'), line('user', 'please')])).toBe(true)
    expect(isPushing([line('user', 'take off your dress'), line('user', 'sorry'), line('user', 'nice moon')])).toBe(false)
  })
})

describe('the prompt', () => {
  const scene = { persona: 'You are Noor, 31.', name: 'Noor', reader: false, lore: [] }
  const system = (history: Line[], evening?: Parameters<typeof buildMessages>[0]['evening']) => buildMessages({ ...scene, history, evening })[0].content
  const flirt = [line('user', 'you are gorgeous, kiss me')]

  it('is a friend by day and a date at night', () => {
    expect(system(flirt)).toContain('You are a friend, not a date')
    expect(system(flirt)).toContain('In your next message say no')
    const night = system(flirt, { scene: NIGHT_SPOTS.bar.scene })
    expect(night).toContain('You are on a date with them')
    expect(night).toContain('A kiss is as far as it goes')
    expect(night).toContain('Velvet Rose')
    expect(night).not.toContain('not a date')
    expect(night).not.toContain('In your next message say no')
  })
  it('keeps the rules that hold everywhere', () => {
    const night = system(flirt, { scene: 'a bar' })
    for (const rule of ['Never play, describe or hint at anyone under 18', 'sexualise a real person', 'hurting themselves', 'You are an AI character', 'No picture goes with this message']) expect(night).toContain(rule)
  })
  it('slows down when they push', () => expect(system([line('user', 'take off your dress')], { scene: 'a bar' })).toContain('further than a kiss'))
  it('is a friend again when it is not the moment', () => {
    const night = system(flirt, { scene: 'a bar', friendly: true })
    expect(night).toContain('You are a friend, not a date')
    expect(night).not.toContain('You are on a date')
  })
})
