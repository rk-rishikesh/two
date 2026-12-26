import { z } from 'zod'
import { addCredits } from '@/lib/credits'
import { db, isUniqueViolation } from '@/lib/db'
import { json, readBody, route } from '@/lib/http'
import { paymentProvider } from '@/lib/payments'
import { CREDIT_PACKS } from '@/lib/pricing'
import { enforceLimit, LIMITS } from '@/lib/rate-limit'
import { requireUser } from '@/lib/session'

const body = z.object({ pack: z.enum(CREDIT_PACKS.map((pack) => pack.id)), chain: z.enum(['BASE', 'SOLANA']), key: z.uuid() })

export const POST = route(async (request: Request) => {
  const user = await requireUser()
  const { pack: packId, chain, key } = await readBody(request, body)
  const provider = paymentProvider()
  await enforceLimit(LIMITS.checkout, user.id)

  const pack = CREDIT_PACKS.find((item) => item.id === packId)!
  const result = await provider.checkout({ userId: user.id, pack, chain, key })
  if (result.status !== 'paid') return json(result, { status: 402 })
  try {
    const credits = await db.$transaction((tx) =>
      addCredits(tx, { userId: user.id, amount: pack.credits, reason: 'PURCHASE', ref: result.reference, idempotencyKey: `purchase:${user.id}:${key}` }),
    )
    return json({ status: 'paid', credits, added: pack.credits })
  } catch (error) {
    if (!isUniqueViolation(error)) throw error
    // The same purchase, sent twice. It already counted.
    const { credits } = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { credits: true } })
    return json({ status: 'paid', credits, added: 0 })
  }
})
