import { z } from 'zod'
import { json, readBody, route } from '@/lib/http'
import { requireAdult } from '@/lib/session'
import { join, meet } from '@/lib/tables'

/** They answer in one go, not word by word, and may need a second try. */
export const maxDuration = 60

/** Sits down with residents who are talking or doing what they planned, or goes to where one of them is. */
export const POST = route(async (request: Request) => {
  const user = await requireAdult()
  const seat = await readBody(request, z.union([z.object({ scene: z.uuid() }), z.object({ plan: z.uuid() }), z.object({ with: z.string().min(1).max(80) })]))
  return json('with' in seat ? await meet(user, seat.with) : await join(user, seat))
})
