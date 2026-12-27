import { describe, expect, it } from 'vitest'
import { castPlot } from '@/lib/life/plots'
import { clockAt, minuteOf } from '@/lib/town'

describe('the town’s clock', () => {
  it('puts the small hours at the end of the day before', () => {
    expect(minuteOf('2027-03-10', 6)).toBeLessThan(minuteOf('2027-03-10', 23))
    expect(minuteOf('2027-03-10', 1)).toBeGreaterThan(minuteOf('2027-03-10', 23))
    expect(minuteOf('2027-03-11', 6) - minuteOf('2027-03-10', 5, 59)).toBe(1)
  })
  it('counts the minutes where they are, half-hour zones too', () => {
    const at = new Date('2027-03-10T10:40:00Z')
    expect(clockAt(at, 'UTC')).toBe(minuteOf('2027-03-10', 10, 40))
    expect(clockAt(at, 'Asia/Kolkata')).toBe(minuteOf('2027-03-10', 16, 10))
    expect(clockAt(at, 'Nowhere/Land')).toBe(minuteOf('2027-03-10', 10, 40))
  })
})

describe('the golden ticket', () => {
  const people = ['a', 'b', 'c', 'd', 'e', 'f'].map((slug) => ({ slug, age: 30, district: 'CORNER' as const }))
  const plan = (first: string | null, busy: string[] = []) => castPlot({ people, busy, recent: ['f', 'f', 'f'], couples: [], ended: () => 0, active: [], first, random: () => 0.5 })
  it('makes the next story about them, however often they were in one', () => {
    expect(plan('f')?.leads).toContain('f')
    expect(plan(null)?.leads).not.toContain('f')
  })
  it('waits while they are in the middle of another', () => {
    expect(plan('f', ['f'])?.leads).not.toContain('f')
  })
})
