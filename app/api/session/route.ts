import { z } from 'zod'
import { addCredits } from '@/lib/credits'
import { db } from '@/lib/db'
import { ApiError, json, readBody, route } from '@/lib/http'
import { toMe } from '@/lib/me'
import { WELCOME_CREDITS } from '@/lib/pricing'
import { clientAddress, enforceLimit, LIMITS } from '@/lib/rate-limit'
import { findSessionUser, startSession } from '@/lib/session'

const body = z.object({ ageConfirmed: z.boolean(), timezone: z.string().max(64).optional() })

/** Starts a guest once they have confirmed their age. Calling it again just returns them. */
export const POST = route(async (request: Request) => {
  const { ageConfirmed, timezone } = await readBody(request, body)

  const known = await findSessionUser()
  if (known) {
    const user = timezone && timezone !== known.timezone ? await db.user.update({ where: { id: known.id }, data: { timezone } }) : known
    return json(toMe(user))
  }

  if (!ageConfirmed) throw new ApiError(403, 'age_required', 'You must be 18 or over.')
  await enforceLimit(LIMITS.newSession, await clientAddress())
  const user = await db.$transaction(async (tx) => {
    const { id } = await tx.user.create({ data: { ageConfirmedAt: new Date(), timezone } })
    await addCredits(tx, { userId: id, amount: WELCOME_CREDITS, reason: 'WELCOME', idempotencyKey: `welcome:${id}` })
    return tx.user.findUniqueOrThrow({ where: { id } })
  })
  await startSession(user.id)
  return json(toMe(user), { status: 201 })
})
