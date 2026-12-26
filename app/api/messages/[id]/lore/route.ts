import { z } from 'zod'
import { json, readBody, route } from '@/lib/http'
import { setLore } from '@/lib/lore'
import { requireUser } from '@/lib/session'

const body = z.object({ saved: z.boolean() })

export const POST = route(async (request: Request, { params }: RouteContext<'/api/messages/[id]/lore'>) => {
  const user = await requireUser()
  const { saved } = await readBody(request, body)
  return json(await setLore(user, z.uuid().parse((await params).id), saved))
})
