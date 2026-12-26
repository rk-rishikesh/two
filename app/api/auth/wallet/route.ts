import { z } from 'zod'
import { verifyWallet, walletChallenge } from '@/lib/auth'
import { json, readBody, route } from '@/lib/http'
import { toMe } from '@/lib/me'
import { enforceLimit, LIMITS } from '@/lib/rate-limit'
import { requireUser, startSession } from '@/lib/session'

const body = z.discriminatedUnion('step', [
  z.object({ step: z.literal('challenge'), chain: z.enum(['BASE', 'SOLANA']), address: z.string().max(64) }),
  z.object({ step: z.literal('verify'), challengeId: z.uuid(), message: z.string().max(1000), signature: z.string().max(300) }),
])

export const POST = route(async (request: Request) => {
  const user = await requireUser()
  const input = await readBody(request, body)
  await enforceLimit(LIMITS.authTry, user.id)
  if (input.step === 'challenge') return json(await walletChallenge(user, input.chain, input.address, request.headers.get('host') ?? 'spirits.world'))
  const result = await verifyWallet(user, input)
  if (result.switched) await startSession(result.user.id)
  return json({ me: toMe(result.user), switched: result.switched })
})
