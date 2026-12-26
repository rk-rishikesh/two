import { z } from 'zod'
import { json, readBody, route } from '@/lib/http'
import { getTown } from '@/lib/life/view'
import { enforceLimit, LIMITS } from '@/lib/rate-limit'
import { requireUser } from '@/lib/session'
import { promise } from '@/lib/tables'

/** "I'll be there", and taking it back. */
export const POST = route(async (request: Request) => {
  const user = await requireUser()
  const { plan, going } = await readBody(request, z.object({ plan: z.uuid(), going: z.boolean() }))
  await enforceLimit(LIMITS.vote, user.id)
  await promise(user, plan, going)
  return json(await getTown(user))
})
