import { z } from 'zod'
import { json, readBody, route } from '@/lib/http'
import { movesFor } from '@/lib/moves'
import { requireAdult } from '@/lib/session'

export const maxDuration = 15

const body = z.object({ slug: z.string().max(40) })

/** What the user could say or do next on a date. */
export const POST = route(async (request: Request) => {
  const user = await requireAdult()
  const { slug } = await readBody(request, body)
  return json({ moves: await movesFor(user, slug) })
})
