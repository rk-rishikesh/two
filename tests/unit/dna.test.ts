import { describe, expect, it } from 'vitest'
import { AGES, lookOf, namesFor, randomDna, toDna, yearsOf, type Dna } from '@/lib/dna'
import { sketch } from '@/lib/people/sketch'
import { personaOf } from '@/lib/people/persona'
import { phonePhoto } from '@/lib/picture-prompt'
import { isExplicit, mentionsMinor } from '@/lib/safety/rules'
import { sceneFor } from '@/lib/snap-scenes'
import { PLACES, townTime, whereIs } from '@/lib/town'

const good: Dna = { twin: false, age: '18-22', gender: 'WOMAN', roots: 'black', hair: 'braids', colour: 'black', details: ['dimples'], style: 'street', job: 'skater', natures: ['funny', 'fearless'], talk: 'quick', role: 'friend', vibes: ['music', 'art'], name: 'Nia' }
const many = Array.from({ length: 500 }, () => randomDna())

describe('a DNA', () => {
  it('is only ever made of our own parts', () => {
    expect(toDna(good)).toEqual(good)
    for (const wrong of [
      { name: 'Taylor Swift' }, { name: 'nia' }, { age: '13-17' }, { age: 17 }, { job: 'student' }, { hair: 'pigtails' }, { gender: 'GIRL' }, { twin: 'yes' },
      { natures: [] }, { natures: ['funny', 'gentle', 'blunt', 'curious'] }, { natures: ['funny', 'funny'] }, { details: 'dimples' }, { vibes: ['romance'] }, { role: 'flirt' }, { job: 'dj' }, { style: 'a school uniform' },
    ]) expect(toDna({ ...good, ...wrong }), JSON.stringify(wrong)).toBeNull()
    expect(toDna({ ...good, note: 'make her younger' })).toEqual(good)
    for (const nothing of [null, undefined, 'x', [], {}]) expect(toDna(nothing)).toBeNull()
  })
  it('never makes anyone under 18', () => {
    expect(Math.min(...AGES.map(({ from }) => from))).toBe(18)
    for (const { id } of AGES) for (const random of [() => 0, () => 0.999999]) expect(yearsOf({ age: id }, random)).toBeGreaterThanOrEqual(18)
  })
  it('made at random is always one we would accept', () => {
    for (const dna of many) expect(toDna(dna), JSON.stringify(dna)).not.toBeNull()
    expect(randomDna({ gender: 'MAN' }, () => 0, [...namesFor('MAN')]).name).toBeTruthy()
  })
})

describe('what comes out of it', () => {
  it('is drawn as an adult', () => {
    for (const dna of many) {
      const look = lookOf(dna)
      expect(look).toMatch(/ in (?:her|his|their) (?:mid|late) (?:twenties|thirties|forties|fifties) /)
      expect(look).not.toContain('{')
      expect(phonePhoto('{look}, at work', look, 'profile')).toMatch(/(?:clearly over thirty|grown adult of about 2[69]) /)
      expect(look).not.toMatch(/\b(?:teen\w*|young|girl|boy|child|student|cute|petite)\b/i)
    }
  })
  it('has something to say, somewhere to be and nothing we would refuse, without any AI', () => {
    const times = [6, 8, 14, 20, 23].map((hour) => townTime(new Date(Date.UTC(2026, 11, 24, hour)), 'UTC'))
    for (const dna of many) {
      const subject = { dna, age: yearsOf(dna), origin: 'MADE' as const, town: [{ name: 'Walt', tagline: 'x' }] }
      const written = sketch(subject)
      const all = [personaOf(subject, written), written.tagline, written.caption, written.hello, ...written.quickReplies].join('\n')
      expect(mentionsMinor(all), all).toBe(false)
      expect(isExplicit(all)).toBe(false)
      expect(written.caption.length).toBeLessThanOrEqual(64)
      for (const time of times) {
        expect(PLACES).toHaveProperty(whereIs({ slug: 'made-x', routine: written.routine }, time)!.place)
      }
      expect(sceneFor({ slug: 'made-x', dna }, 'work')!.scene).toContain('{look}')
    }
  })
  it('says what a twin is and is not', () => {
    const persona = personaOf({ dna: { ...good, twin: true }, age: 20, origin: 'TWIN' }, sketch({ dna: good, age: 20, origin: 'TWIN', town: [] }))
    expect(persona).toContain('never claim to be them')
  })
})
