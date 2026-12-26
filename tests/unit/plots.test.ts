import { describe, expect, it } from 'vitest'
import { MEETINGS, pickMeeting } from '@/lib/life/meetings'
import { LIVES } from '@/lib/life/lives'
import { canDate, castPlot, couplesFrom, PLOT_KINDS, type Player } from '@/lib/life/plots'
import { seedSpirits } from '../../prisma/spirits'

const person = (slug: string, age = 30, district: Player['district'] = 'CORNER'): Player => ({ slug, age, district })
const people = [person('bee'), person('jonah', 28), person('walt', 58), person('leo', 19), person('mika', 21)]
const base = { people, busy: [], recent: [], couples: [], ended: () => 9, active: [], random: () => 0.5 }
const every = (from: Partial<Parameters<typeof castPlot>[0]>) => Array.from({ length: 200 }, (_, index) => castPlot({ ...base, random: () => (Math.sin(index * 12.9898 + 1) * 43758.5453 % 1 + 1) % 1, ...from }))

describe('who a story happens to', () => {
  it('lets only people of 25 and older, near enough in age, fall in love', () => {
    expect(canDate(person('a', 25), person('b', 30))).toBe(true)
    expect(canDate(person('a', 24), person('b', 30))).toBe(false)
    expect(canDate(person('a', 30), person('b', 58))).toBe(false)
    for (const plot of every({})) if (plot?.kind === 'love') expect(plot.leads.toSorted()).toEqual(['bee', 'jonah'])
  })
  it('never picks someone who is in one already, or two of a kind', () => {
    for (const plot of every({ busy: ['bee', 'walt'], active: PLOT_KINDS.filter((kind) => kind !== 'feud') })) {
      expect(plot?.kind).toBe('feud')
      expect([...plot!.leads, ...plot!.extras]).not.toContain('bee')
    }
  })
  it('marries only couples', () => {
    expect(every({}).some((plot) => plot?.kind === 'wedding')).toBe(false)
    expect(every({ couples: [{ who: ['bee', 'jonah'], state: 'together' }] }).some((plot) => plot?.kind === 'wedding' && plot.leads.includes('bee'))).toBe(true)
  })
})

it('works out who is with whom from how the stories ended', () => {
  const who = ['bee', 'jonah']
  const love = { kind: 'love', who, decided: 0 }
  expect(couplesFrom([love])).toEqual([{ who, state: 'together' }])
  expect(couplesFrom([{ ...love, decided: 1 }])).toEqual([])
  expect(couplesFrom([love, { kind: 'wedding', who: ['jonah', 'bee'], decided: 0 }])).toEqual([{ who: ['jonah', 'bee'], state: 'married' }])
  expect(couplesFrom([love, { kind: 'wedding', who, decided: 1 }])).toEqual([])
  expect(couplesFrom([love, { kind: 'feud', who, decided: 1 }, { kind: 'trouble', who, decided: 1 }])).toEqual([])
})

describe('what people talk about', () => {
  it('is not what the last few did', () => {
    const lately: string[] = []
    for (let turn = 0; turn < 60; turn++) {
      const { kind, how } = pickMeeting({ warmth: 3, lately: lately.slice(0, 7), canDate: false, random: () => (turn * 0.137) % 1 })
      expect(lately.slice(0, 7)).not.toContain(kind)
      expect(kind).not.toMatch(/first|spark|peace/)
      expect(how).not.toBe('')
      lately.unshift(kind)
    }
  })
  it('starts at the beginning for strangers', () => expect(pickMeeting({ warmth: null, lately: ['first'], canDate: false, random: () => 0 }).kind).toBe('first'))
  it('has enough kinds that a day never runs out', () => expect(MEETINGS.length).toBeGreaterThan(14))
})

it('gives everyone in town something to want', () => expect(Object.keys(LIVES).toSorted()).toEqual(seedSpirits.map(({ slug }) => slug).toSorted()))
