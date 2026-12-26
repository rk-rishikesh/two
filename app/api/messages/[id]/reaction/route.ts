import { z } from 'zod'
import { db } from '@/lib/db'
import { ApiError, json, readBody, route } from '@/lib/http'
import { REACTIONS } from '@/lib/reactions'
import { requireUser } from '@/lib/session'

const body = z.object({ reaction: z.enum(REACTIONS).nullable() })

export const POST = route(async (request: Request, { params }: RouteContext<'/api/messages/[id]/reaction'>) => {
  const user = await requireUser()
  const { reaction } = await readBody(request, body)
  const { count } = await db.message.updateMany({
    where: { id: z.uuid().parse((await params).id), role: 'SPIRIT', kind: { in: ['TEXT', 'VOICE'] }, match: { userId: user.id, spirit: { format: 'MESSENGER' } } },
    data: { reaction },
  })
  if (!count) throw new ApiError(404, 'message_gone', 'That message is gone.')
  return json({ reaction })
})
