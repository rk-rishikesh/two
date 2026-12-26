/** A day is a calendar day where the user is, written YYYY-MM-DD. */

const validZone = (timeZone: string | null | undefined): string => {
  if (!timeZone) return 'UTC'
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone })
    return timeZone
  } catch {
    return 'UTC'
  }
}

export function dayIn(timeZone: string | null | undefined, at: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: validZone(timeZone), year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(at)
  const get = (type: string) => parts.find((part) => part.type === type)!.value
  return `${get('year')}-${get('month')}-${get('day')}`
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

export type Streak = { count: number; day: string | null }

/** Call when the user does something: sends a chat, sends a snap, opens a snap. */
export function advanceStreak(streak: Streak, today: string): { count: number; day: string } {
  if (!streak.day) return { count: 1, day: today }
  const gap = daysBetween(streak.day, today)
  // Flying west can move "today" backwards. That should not cost anyone their streak.
  if (gap <= 0) return { count: Math.max(streak.count, 1), day: streak.day }
  return { count: gap === 1 ? streak.count + 1 : 1, day: today }
}

/** What to show right now. `atRisk` means it ends tonight unless they say something. */
export function currentStreak(streak: Streak, today: string): { count: number; atRisk: boolean } {
  if (!streak.day) return { count: 0, atRisk: false }
  const gap = daysBetween(streak.day, today)
  if (gap > 1) return { count: 0, atRisk: false }
  return { count: streak.count, atRisk: gap === 1 && streak.count > 1 }
}
