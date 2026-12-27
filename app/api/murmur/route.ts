import { z } from 'zod'
import { json, route } from '@/lib/http'
import { getFeed } from '@/lib/murmur'
import { requireUser } from '@/lib/session'

const query = z.object({ before: z.string().regex(/^\d{1,9}_[0-9a-f-]{36}$/).optional(), who: z.string().max(60).optional(), following: z.literal('1').optional() })

export const GET = route(async (request: Request) => {
  const user = await requireUser()
  const { before, who, following } = query.parse(Object.fromEntries(new URL(request.url).searchParams))
  return json(await getFeed(user, { before, who, following: following === '1' }))
})
