import { z } from 'zod'
import { db } from '@/lib/db'
import { json, readBody, route } from '@/lib/http'
import { toMe } from '@/lib/me'
import { requireUser } from '@/lib/session'
import { GENDERS, INTENT_IDS, toTaste, VIBE_IDS } from '@/lib/taste'

const body = z.object({
  intents: z.array(z.enum(INTENT_IDS)).max(INTENT_IDS.length),
  gender: z.enum(GENDERS).nullable(),
  meets: z.array(z.enum(GENDERS)).max(GENDERS.length),
  vibes: z.array(z.enum(VIBE_IDS)).max(VIBE_IDS.length),
})

export const POST = route(async (request: Request) => {
  const { id } = await requireUser()
  const taste = toTaste(await readBody(request, body))!
  return json(toMe(await db.user.update({ where: { id }, data: { ...taste, tasteAt: new Date() } })))
})
