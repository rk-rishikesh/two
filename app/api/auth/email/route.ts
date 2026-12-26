import { z } from 'zod'
import { emailChallenge, verifyEmail } from '@/lib/auth'
import { json, readBody, route } from '@/lib/http'
import { toMe } from '@/lib/me'
import { enforceLimit, LIMITS } from '@/lib/rate-limit'
import { requireUser, startSession } from '@/lib/session'

const body = z.discriminatedUnion('step', [
  z.object({ step: z.literal('request'), email: z.email().max(200) }),
  z.object({ step: z.literal('verify'), challengeId: z.uuid(), code: z.string().regex(/^\d{6}$/) }),
])

export const POST = route(async (request: Request) => {
  const user = await requireUser()
  const input = await readBody(request, body)
  if (input.step === 'request') {
    await enforceLimit(LIMITS.authCode, user.id)
    return json(await emailChallenge(user, input.email))
  }
  await enforceLimit(LIMITS.authTry, user.id)
  const result = await verifyEmail(user, input)
  if (result.switched) await startSession(result.user.id)
  return json({ me: toMe(result.user), switched: result.switched })
})
