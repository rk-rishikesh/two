import { z } from 'zod'
import { json, readBody, route } from '@/lib/http'
import { getTown, vote } from '@/lib/life/view'
import { enforceLimit, LIMITS } from '@/lib/rate-limit'
import { requireUser } from '@/lib/session'

export const GET = route(async () => json(await getTown(await requireUser())))

/** Has a say in what somebody does. */
export const POST = route(async (request: Request) => {
  const user = await requireUser()
  const { choice } = await readBody(request, z.object({ choice: z.union([z.literal(0), z.literal(1)]) }))
  await enforceLimit(LIMITS.vote, user.id)
  return json(await vote(user, choice))
})
