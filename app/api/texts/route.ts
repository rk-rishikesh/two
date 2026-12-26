import { z } from 'zod'
import { db } from '@/lib/db'
import { json, readBody, route } from '@/lib/http'
import { toMe } from '@/lib/me'
import { requireUser } from '@/lib/session'

/** Whether characters may text first. */
export const POST = route(async (request: Request) => {
  const { id } = await requireUser()
  const { on } = await readBody(request, z.object({ on: z.boolean() }))
  return json(toMe(await db.user.update({ where: { id }, data: { textsFirst: on } })))
})
