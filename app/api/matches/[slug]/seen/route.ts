import { z } from 'zod'
import { json, readBody, route } from '@/lib/http'
import { markSeen } from '@/lib/matches'
import { requireUser } from '@/lib/session'

const body = z.object({ ids: z.array(z.uuid()).max(200) })

export const POST = route(async (request: Request, { params }: RouteContext<'/api/matches/[slug]/seen'>) => {
  const user = await requireUser()
  const { ids } = await readBody(request, body)
  await markSeen(user, (await params).slug, ids)
  return json({ ok: true })
})
