import { z } from 'zod'
import { NIGHT_SPOT_IDS } from '@/lib/after-dark'
import { json, readBody, route } from '@/lib/http'
import { getNight, sayGoodnight, startEvening } from '@/lib/nights'
import { enforceLimit, LIMITS } from '@/lib/rate-limit'
import { requireAdult } from '@/lib/session'

export const maxDuration = 30

export const GET = route(async () => json(await getNight(await requireAdult())))

const body = z.object({ slug: z.string().max(40), /** Null: goodnight. */ spot: z.enum(NIGHT_SPOT_IDS).nullable() })

export const POST = route(async (request: Request) => {
  const user = await requireAdult()
  const { slug, spot } = await readBody(request, body)
  await enforceLimit(LIMITS.evening, user.id)
  if (spot) await startEvening(user, slug, spot)
  else await sayGoodnight(user, slug)
  return json({ ok: true })
})
