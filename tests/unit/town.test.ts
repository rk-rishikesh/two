import { describe, expect, it } from 'vitest'
import { seedSpirits } from '@/prisma/spirits'
import { eventOf, moodOf, PLACES, sinceSix, spoken, townTime, weatherIn, whereIs } from '@/lib/town'

describe('the clock in town', () => {
  it('goes by the visitor’s own time zone', () => {
    const at = new Date('2026-12-25T20:00:00Z')
    expect(townTime(at, 'UTC')).toMatchObject({ day: '2026-12-25', part: 'evening' })
    expect(townTime(at, 'Asia/Tokyo')).toMatchObject({ day: '2026-12-25', part: 'night', hour: 5 })
    expect(townTime(at, 'Not/AZone')).toEqual(townTime(at, 'UTC'))
  })
  it('counts a night as one night', () => {
    const late = townTime(new Date('2026-12-25T23:30:00Z'), 'UTC')
    const small = townTime(new Date('2026-12-26T03:00:00Z'), 'UTC')
    expect(small).toMatchObject({ day: late.day, part: late.part })
    expect(spoken(small)).toBe('Friday night')
  })
})

describe('where people are', () => {
  const days = Array.from({ length: 28 }, (_, day) => ['T08', 'T14', 'T20', 'T23'].map((hour) => townTime(new Date(Date.UTC(2026, 11, 1 + day, Number(hour.slice(1)))), 'UTC')))
  it.each(seedSpirits.map(({ slug, routine }) => [slug, routine] as const))('%s always has somewhere to be, and is not always in one place', (slug, routine) => {
    const spots = days.flat().map((time) => whereIs({ slug, routine }, time))
    for (const spot of spots) expect(PLACES).toHaveProperty(spot!.place)
    expect(new Set(spots.map((spot) => spot!.doing)).size).toBeGreaterThan(5)
    expect(new Set(spots.map((spot) => spot!.place)).size).toBeGreaterThan(2)
  })
  it('stays the same for as long as that part of the day lasts', () => {
    const [early, later] = [new Date('2026-12-25T18:05:00Z'), new Date('2026-12-25T22:50:00Z')].map((at) => townTime(at, 'UTC'))
    expect(whereIs({ slug: 'walt' }, early)).toEqual(whereIs({ slug: 'walt' }, later))
    expect(weatherIn(early)).toBe(weatherIn(later))
  })
  it('has film night on Thursdays', () => {
    expect(whereIs({ slug: 'bee' }, townTime(new Date('2026-12-24T20:00:00Z'), 'UTC'))).toMatchObject({ place: 'plants', doing: expect.stringContaining('film night') })
  })
  it('does not know strangers', () => expect(whereIs({ slug: 'nobody' }, days[0][0])).toBeNull())
})

describe('a day of their own', () => {
  const time = townTime(new Date('2026-12-25T14:00:00Z'), 'UTC')
  const plan = { id: '1', day: time.day, part: time.part, place: 'park' as const, who: ['walt'], what: 'feeding ducks' }
  it('goes by what they planned, and first by what they promised someone', () => {
    expect(whereIs({ slug: 'walt' }, time, [plan])).toEqual({ place: 'park', doing: 'feeding ducks' })
    expect(whereIs({ slug: 'walt' }, time, [plan, { ...plan, who: ['walt', 'juno'], place: 'dome', what: 'waiting for a comet' }])?.place).toBe('dome')
    expect(whereIs({ slug: 'juno' }, time, [plan])).toEqual(whereIs({ slug: 'juno' }, time))
    expect(whereIs({ slug: 'walt' }, time, [{ ...plan, part: 'night' }])).toEqual(whereIs({ slug: 'walt' }, time))
  })
  it('puts the small hours at the end of the day', () => expect([6, 12, 23, 0, 5].map(sinceSix)).toEqual([0, 6, 17, 18, 23]))
  it('has a different event every day for a month', () => {
    const days = Array.from({ length: 31 }, (_, day) => eventOf(`2026-12-${String(day + 1).padStart(2, '0')}`))
    expect(new Set(days).size).toBe(31)
  })
  it('does not leave anyone in the same mood all week', () => {
    const moods = Array.from({ length: 7 }, (_, day) => moodOf('walt', { ...time, day: `2026-12-${day + 10}` }))
    expect(new Set(moods).size).toBeGreaterThan(2)
  })
})
