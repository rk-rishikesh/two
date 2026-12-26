import { z } from 'zod'
import { json, readBody, route } from '@/lib/http'
import { enforceLimit, LIMITS } from '@/lib/rate-limit'
import { requireAdult } from '@/lib/session'
import { speak } from '@/lib/tables'

export const maxDuration = 60

/** Says something to everyone at the table. */
export const POST = route(async (request: Request, { params }: RouteContext<'/api/table/[id]'>) => {
  const user = await requireAdult()
  const id = z.uuid().parse((await params).id)
  const { text } = await readBody(request, z.object({ text: z.string().trim().min(1).max(1000) }))
  await enforceLimit(LIMITS.chat, user.id)
  await enforceLimit(LIMITS.chatDaily, user.id)
  return json(await speak(user, id, text))
})
