import { z } from 'zod'
import { json, route } from '@/lib/http'
import { requireUser } from '@/lib/session'
import { openMessage } from '@/lib/snaps'

export const POST = route(async (_request: Request, { params }: RouteContext<'/api/messages/[id]/open'>) => {
  const user = await requireUser()
  await openMessage(user, z.uuid().parse((await params).id))
  return json({ ok: true })
})
