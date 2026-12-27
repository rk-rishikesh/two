import { z } from 'zod'
import { json, readBody, route } from '@/lib/http'
import { follow } from '@/lib/murmur'
import { enforceLimit, LIMITS } from '@/lib/rate-limit'
import { requireUser } from '@/lib/session'

export const POST = route(async (request: Request) => {
  const user = await requireUser()
  const { slug, on } = await readBody(request, z.object({ slug: z.string().min(1).max(60), on: z.boolean() }))
  await enforceLimit(LIMITS.heart, user.id)
  await follow(user, slug, on)
  return json({ ok: true })
})
