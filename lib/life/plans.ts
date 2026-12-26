import 'server-only'
import { db } from '@/lib/db'
import type { Part, Plan, PlaceId } from '@/lib/town'

/** What residents agreed to do that day, for whereIs(). */
export async function plansOn(...days: string[]): Promise<(Plan & { plotId: string | null })[]> {
  const rows = await db.townPlan.findMany({ where: { day: { in: days } }, orderBy: { createdAt: 'desc' } })
  return rows.map(({ id, day, part, place, who, what, plotId }) => ({ id, day, part: part as Part, place: place as PlaceId, who, what, plotId }))
}
