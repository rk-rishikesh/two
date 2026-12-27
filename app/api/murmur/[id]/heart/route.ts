import { z } from 'zod'
import { json, readBody, route } from '@/lib/http'
import { heart } from '@/lib/murmur'
import { enforceLimit, LIMITS } from '@/lib/rate-limit'
import { requireUser } from '@/lib/session'

export const POST = route(async (request: Request, { params }: RouteContext<'/api/murmur/[id]/heart'>) => {
  const user = await requireUser()
  const { on } = await readBody(request, z.object({ on: z.boolean() }))
  await enforceLimit(LIMITS.heart, user.id)
  await heart(user, z.uuid().parse((await params).id), on)
  return json({ ok: true })
})
