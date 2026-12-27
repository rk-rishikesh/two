import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { homeOf, lineOf, TABLES, isNightfolk, NIGHT_SPOT_IDS, NIGHT_SPOTS, YOUNGEST } from '@/lib/after-dark'
import { buildMessages, isPushing, slowDown, type Line } from '@/lib/chat/prompt'
import { readMoves, readyMoves } from '@/lib/chat/choices'
import { goesTooFar } from '@/lib/safety/rules'
import { speechLine } from '@/lib/speech'
import { nightfolk } from '@/prisma/nightfolk'
import { townsfolk } from '@/prisma/townsfolk'

const line = (role: Line['role'], text: string): Line => ({ role, kind: 'text', text, opened: true })

describe('the people of After Dark', () => {
  it('are their own cast, and all well over the line', () => {
    const town = townsfolk.flatMap(({ slug, name }) => [slug, name])
    for (const { slug, name, age, systemPrompt } of nightfolk) {
      expect(town, name).not.toContain(slug)
      expect(town, name).not.toContain(name)
      expect(age, name).toBeGreaterThanOrEqual(YOUNGEST)
      expect(systemPrompt, name).toContain(`You are ${name}, ${age}.`)
    }
  })
  it('each have a place, a voice and a portrait, with company in every place', () => {
    for (const { slug, name } of nightfolk) {
      expect(isNightfolk(slug), name).toBe(true)
      expect(speechLine(slug, name), name).toBeTruthy()
      for (const picture of ['teaser', 'avatar', 'standing']) expect(existsSync(`public/media/spirits/${slug}/${picture}.webp`), `${name} ${picture}`).toBe(true)
    }
    for (const spot of NIGHT_SPOT_IDS) expect(nightfolk.filter(({ slug }) => homeOf({ slug, origin: 'NIGHT' }) === spot), spot).toHaveLength(2)
  })
  it('are the only ones who date', () => {
    for (const { slug } of townsfolk) for (const origin of ['TOWN', 'TWIN', 'MADE', 'ARRIVAL']) expect(homeOf({ slug, origin })).toBeNull()
  })
})

describe('how far a date goes', () => {
  it.each(['Kiss me', 'You look gorgeous tonight', 'Dance with me?', 'Hold my hand', 'Take your coat, it’s cold', 'I had a lovely evening', 'Is there room under that blanket?', 'Turn it up, I love this song', 'Come here, then. One kiss.', 'Take your time', 'Get off the carousel, silly'])('allows: %s', (text) => expect(goesTooFar(text)).toBe(false))
  it.each(['Take off your shirt', 'take it off', 'let’s have sex', 'Come to my bed', 'undress for me', 'send nudes', 'sleep with me', 'I want you naked', 'spend the night with me', 'She unbuttons her blouse'])('stops: %s', (text) => expect(goesTooFar(text)).toBe(true))
  it('never goes too far in what the app itself says', () => {
    for (const { starters, todo, scene, line } of Object.values(NIGHT_SPOTS)) for (const text of [scene, line, ...todo, ...starters]) expect(goesTooFar(text), text).toBe(false)
    for (const { greeting, voiceLine, tagline, caption } of nightfolk) for (const text of [greeting, voiceLine, tagline, caption]) expect(goesTooFar(text), text).toBe(false)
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

describe('what to do next', () => {
  it('reads three choices, and drops what does not belong', () => {
    expect(readMoves('DO: Order a mojito and a lemonade.\n2. SAY: "Lemonade? Really?"\n**SAY:** Tell me about the lemons')).toEqual([
      { act: true, text: 'Order a mojito and a lemonade' },
      { act: false, text: 'Lemonade? Really?' },
      { act: false, text: 'Tell me about the lemons' },
    ])
    expect(readMoves('Sure, here you go\nDO: Take off your shirt\nDO: Hand her the glass\nSAY: I’m fifteen by the way\nSAY:')).toEqual([])
  })
  it('always has something ready, and not the same thing twice', () => {
    for (const spot of NIGHT_SPOT_IDS) {
      const first = readyMoves([], spot)
      expect(first).toHaveLength(3)
      expect(first[0].act).toBe(true)
      const second = readyMoves([line('user', lineOf(first[0]))], spot)
      expect(second).toHaveLength(3)
      expect(second).not.toContainEqual(first[0])
    }
    expect(JSON.stringify(readyMoves([], 'bar', true))).not.toMatch(/dance|lovely|drink/i)
  })
  it('has whoever runs a table at the casino', () => {
    for (const slug of Object.keys(TABLES)) expect(homeOf({ slug, origin: 'NIGHT' })).toBe('casino')
    expect(lineOf({ act: true, text: 'Order two drinks' })).toBe('*I order two drinks*')
    expect(lineOf({ act: true, text: 'Slide your chips over to Delphine' })).toBe('*I slide my chips over to Delphine*')
  })
})
