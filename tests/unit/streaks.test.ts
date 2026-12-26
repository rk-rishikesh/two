import { describe, expect, it } from 'vitest'
import { advanceStreak, currentStreak, dayIn } from '@/lib/streaks'

describe('dayIn', () => {
  it('uses the calendar where the user is', () => {
    const at = new Date('2026-03-01T02:30:00Z')
    expect(dayIn('America/Los_Angeles', at)).toBe('2026-02-28')
    expect(dayIn('Asia/Kolkata', at)).toBe('2026-03-01')
  })
  it('falls back to UTC for a zone it does not know', () => {
    expect(dayIn('Mars/Olympus', new Date('2026-03-01T23:59:00Z'))).toBe('2026-03-01')
    expect(dayIn(null, new Date('2026-03-01T23:59:00Z'))).toBe('2026-03-01')
  })
})

describe('advanceStreak', () => {
  it('starts at one', () => expect(advanceStreak({ count: 0, day: null }, '2026-05-01')).toEqual({ count: 1, day: '2026-05-01' }))
  it('does not grow twice in a day', () => expect(advanceStreak({ count: 3, day: '2026-05-01' }, '2026-05-01').count).toBe(3))
  it('grows the next day, across a month end', () => expect(advanceStreak({ count: 3, day: '2026-04-30' }, '2026-05-01')).toEqual({ count: 4, day: '2026-05-01' }))
  it('restarts after a missed day', () => expect(advanceStreak({ count: 9, day: '2026-05-01' }, '2026-05-03').count).toBe(1))
  it('survives flying west, when today goes backwards', () => {
    expect(advanceStreak({ count: 5, day: '2026-05-02' }, '2026-05-01')).toEqual({ count: 5, day: '2026-05-02' })
  })
  it('is not confused by a clock change', () => expect(advanceStreak({ count: 2, day: '2026-03-28' }, '2026-03-29').count).toBe(3))
})

describe('currentStreak', () => {
  it('is safe on the day it was kept', () => expect(currentStreak({ count: 4, day: '2026-05-01' }, '2026-05-01')).toEqual({ count: 4, atRisk: false }))
  it('warns the day after', () => expect(currentStreak({ count: 4, day: '2026-05-01' }, '2026-05-02')).toEqual({ count: 4, atRisk: true }))
  it('is gone the day after that', () => expect(currentStreak({ count: 4, day: '2026-05-01' }, '2026-05-03')).toEqual({ count: 0, atRisk: false }))
})
