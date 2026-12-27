import { z } from 'zod'
import { json, readBody, route } from '@/lib/http'
import { movesFor } from '@/lib/moves'
import { requireAdult } from '@/lib/session'

export const maxDuration = 15

const body = z.object({ slug: z.string().max(40), ideas: z.boolean().default(false) })

/** Things to do on a date, if there are any. With `ideas` there always are. */
export const POST = route(async (request: Request) => {
  const user = await requireAdult()
  const { slug, ideas } = await readBody(request, body)
  return json(await movesFor(user, slug, ideas))
})
