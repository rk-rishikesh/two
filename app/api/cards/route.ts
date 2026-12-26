import { z } from 'zod'
import { json, readBody, route } from '@/lib/http'
import { enforceLimit, LIMITS } from '@/lib/rate-limit'
import { drawCards } from '@/lib/readings'
import { requireAdult } from '@/lib/session'

const body = z.object({ slug: z.string().max(40), spread: z.enum(['daily', 'three']) })

export const POST = route(async (request: Request) => {
  const user = await requireAdult()
  const { slug, spread } = await readBody(request, body)
  await enforceLimit(LIMITS.draw, user.id)
  const { message, drawn } = await drawCards(user, slug, spread)
  return json({ message, drawn }, { status: drawn ? 201 : 200 })
})
