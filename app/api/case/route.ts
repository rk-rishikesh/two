import { z } from 'zod'
import { json, readBody, route } from '@/lib/http'
import { accuse, casePage, question } from '@/lib/cases'
import { enforceLimit, LIMITS } from '@/lib/rate-limit'
import { requireUser } from '@/lib/session'

export const maxDuration = 60

export const GET = route(async () => json(await casePage(await requireUser())))

/** Asks a resident something, or says who did it. */
export const POST = route(async (request: Request) => {
  const user = await requireUser()
  const who = z.string().min(1).max(80)
  const body = await readBody(request, z.union([z.object({ ask: who, text: z.string().trim().min(1).max(400) }), z.object({ accuse: who })]))
  if ('accuse' in body) {
    await enforceLimit(LIMITS.accuse, user.id)
    return json(await accuse(user, body.accuse))
  }
  await enforceLimit(LIMITS.chat, user.id)
  await enforceLimit(LIMITS.chatDaily, user.id)
  return json(await question(user, body.ask, body.text))
})
