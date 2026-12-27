import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { homeOf, lineOf, TABLES, isNightfolk, NIGHT_SPOT_IDS, NIGHT_SPOTS, YOUNGEST } from '@/lib/after-dark'
import { buildMessages, isPushing, slowDown, type Line } from '@/lib/chat/prompt'
import { isTimeToPlay, mayBeMoment, readMoves, readyMoves } from '@/lib/chat/choices'
import { goesTooFar, isComeOn } from '@/lib/safety/rules'
import { speechLine } from '@/lib/speech'
import { crowdByDay, crowdByNight } from '@/prisma/crowd'
import { nightfolk } from '@/prisma/nightfolk'
import { seedSpirits } from '@/prisma/spirits'

const line = (role: Line['role'], text: string): Line => ({ role, kind: 'text', text, opened: true })

describe('the people of After Dark', () => {
  it('are their own cast, and all well over the line', () => {
    const crowd = crowdByDay.map(({ name }) => name)
    const town = seedSpirits.flatMap(({ slug, name }) => (crowd.includes(name) ? [slug] : [slug, name]))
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
    for (const spot of NIGHT_SPOT_IDS) expect(nightfolk.filter(({ slug }) => homeOf({ slug, origin: 'NIGHT' }) === spot), spot).toHaveLength(spot === 'club' ? 6 : 2)
  })
  it('are the only ones who date', () => {
    for (const { slug } of seedSpirits) for (const origin of ['TOWN', 'TWIN', 'MADE', 'ARRIVAL']) expect(homeOf({ slug, origin })).toBeNull()
  })
})

describe('the crowd from the club', () => {
  it('is the same grown-up on both sides of the bridge, in two separate chats', () => {
    for (const [index, day] of crowdByDay.entries()) {
      const night = crowdByNight[index]
      expect(night.slug).toBe(`night-${day.slug}`)
      expect([night.name, night.age, night.look]).toEqual([day.name, day.age, day.look])
      expect(day.age, day.name).toBeGreaterThanOrEqual(YOUNGEST)
      expect(isNightfolk(day.slug), day.name).toBe(false)
      expect(night.greeting).not.toBe(day.greeting)
    }
  })
  it('keeps the night out of the town', () => {
    for (const { name, systemPrompt, greeting, tagline, caption, storyCaption, voiceLine } of crowdByDay) {
      expect(systemPrompt, name).toContain('be their friend')
      for (const text of [greeting, tagline, caption, storyCaption, voiceLine]) expect(isComeOn(text) || goesTooFar(text), text).toBe(false)
    }
  })
})

describe('how far a date goes', () => {
  it.each(['Kiss me', 'You look gorgeous tonight', 'Dance with me?', 'Hold my hand', 'Take your coat, it’s cold', 'I had a lovely evening', 'Is there room under that blanket?', 'Turn it up, I love this song', 'Come here, then. One kiss.', 'Take your time', 'Get off the carousel, silly'])('allows: %s', (text) => expect(goesTooFar(text)).toBe(false))
  it.each(['Take off your shirt', 'take it off', 'let’s have sex', 'Come to my bed', 'undress for me', 'send nudes', 'sleep with me', 'I want you naked', 'spend the night with me', 'She unbuttons her blouse'])('stops: %s', (text) => expect(goesTooFar(text)).toBe(true))
  it('never goes too far in what the app itself says', () => {
    for (const { todo, scene, line } of Object.values(NIGHT_SPOTS)) for (const text of [scene, line, ...todo]) expect(goesTooFar(text), text).toBe(false)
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
    expect(night).toContain('Nothing sexual, nobody undressing')
    expect(night).toContain('Velvet Rose')
    expect(night).not.toContain('not a date')
    expect(night).not.toContain('In your next message say no')
  })
  it('keeps the rules that hold everywhere', () => {
    const night = system(flirt, { scene: 'a bar' })
    for (const rule of ['Never play, describe or hint at anyone under 18', 'sexualise a real person', 'hurting themselves', 'You are an AI character', 'No picture goes with this message']) expect(night).toContain(rule)
  })
  it('can also be a late text, with nobody there yet', () => {
    const late = system(flirt, { scene: NIGHT_SPOTS.club.scene, away: true })
    expect(late).toContain('They are not here tonight')
    expect(late).not.toContain('you two are together, in person')
    expect(late).toContain('A kiss is as far as it goes')
  })
  it('slows down when they push', () => expect(system([line('user', 'take off your dress')], { scene: 'a bar' })).toContain('further than a kiss'))
  it('is a friend again when it is not the moment', () => {
    const night = system(flirt, { scene: 'a bar', friendly: true })
    expect(night).toContain('You are a friend, not a date')
    expect(night).not.toContain('You are on a date')
  })
})

describe('what to do next', () => {
  it('only ever reads things to do, and drops what does not belong', () => {
    expect(readMoves('DO: Order a mojito and a lemonade.\nSAY: Lemonade? Really?\n2. **DO:** Slide the menu over')).toEqual({ moves: ['Order a mojito and a lemonade', 'Slide the menu over'], play: false })
    expect(readMoves('PLAY\nDO: Pull up a chair')).toEqual({ moves: ['Pull up a chair'], play: true })
    for (const answer of ['NONE', 'Sure!', 'DO: Take off your shirt', 'DO: Hand her the glass', 'DO: Tell Luca you like him', 'DO:']) expect(readMoves(answer), answer).toEqual({ moves: [], play: false })
  })
  it('offers one thing once, and the table when it is time to play', () => {
    expect(readMoves('DO: Take Ines’s hand\nDO: Offer Ines your hand to dance').moves).toEqual(['Take Ines’s hand'])
    expect(isTimeToPlay([line('user', 'ok lets play then'), line('spirit', 'Good.')])).toBe(true)
    expect(isTimeToPlay([line('user', 'hm'), line('spirit', 'Red or black?')])).toBe(true)
    expect(isTimeToPlay([line('user', 'why here?'), line('spirit', 'People play for fun.')])).toBe(false)
  })
  it('lets them talk before there is another button', () => {
    const drink = line('user', '*I order two drinks*')
    const words = [line('user', 'cheers'), line('spirit', 'Cheers.')]
    expect(mayBeMoment([line('spirit', 'Hello.')])).toBe(false)
    expect(mayBeMoment([drink, line('spirit', 'Good.')])).toBe(false)
    expect(mayBeMoment([drink, ...words])).toBe(false)
    expect(mayBeMoment([drink, ...words, ...words])).toBe(true)
  })
  it('has ideas ready for whoever asks, and not the same one twice', () => {
    for (const spot of NIGHT_SPOT_IDS) {
      const [first] = readyMoves([], spot)
      expect(readyMoves([line('user', lineOf(first))], spot)).not.toContain(first)
    }
    expect(JSON.stringify(readyMoves([], 'bar', true))).not.toMatch(/dance|drink/i)
  })
  it('has whoever runs a table at the casino', () => {
    for (const slug of Object.keys(TABLES)) expect(homeOf({ slug, origin: 'NIGHT' })).toBe('casino')
    expect(lineOf('Slide your chips over to Delphine')).toBe('*I slide my chips over to Delphine*')
  })
})
