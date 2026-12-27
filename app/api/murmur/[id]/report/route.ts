import { z } from 'zod'
import { json, route } from '@/lib/http'
import { report } from '@/lib/murmur'
import { enforceLimit, LIMITS } from '@/lib/rate-limit'
import { requireUser } from '@/lib/session'

export const POST = route(async (_request: Request, { params }: RouteContext<'/api/murmur/[id]/report'>) => {
  const user = await requireUser()
  await enforceLimit(LIMITS.heart, user.id)
  await report(user, z.uuid().parse((await params).id))
  return json({ ok: true })
})
