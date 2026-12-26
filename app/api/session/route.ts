import { z } from 'zod'
import { addCredits } from '@/lib/credits'
import { db } from '@/lib/db'
import { json, readBody, route } from '@/lib/http'
import { toMe } from '@/lib/me'
import { WELCOME_CREDITS } from '@/lib/pricing'
import { clientAddress, enforceLimit, LIMITS } from '@/lib/rate-limit'
import { findSessionUser, startSession } from '@/lib/session'

const body = z.object({ /** They said they are 18 or over. */ ageConfirmed: z.boolean().default(false), timezone: z.string().max(64).optional() })

/** Starts a guest. Calling it again returns them, with what is new about them written down. */
export const POST = route(async (request: Request) => {
  const { ageConfirmed, timezone } = await readBody(request, body)

  const known = await findSessionUser()
  if (known) {
    const news = {
      ...(timezone && timezone !== known.timezone && { timezone }),
      ...(ageConfirmed && !known.ageConfirmedAt && { ageConfirmedAt: new Date() }),
    }
    const user = Object.keys(news).length ? await db.user.update({ where: { id: known.id }, data: news }) : known
    return json(toMe(user))
  }

  await enforceLimit(LIMITS.newSession, await clientAddress())
  const user = await db.$transaction(async (tx) => {
    const { id } = await tx.user.create({ data: { ageConfirmedAt: ageConfirmed ? new Date() : null, timezone } })
    await addCredits(tx, { userId: id, amount: WELCOME_CREDITS, reason: 'WELCOME', idempotencyKey: `welcome:${id}` })
    return tx.user.findUniqueOrThrow({ where: { id } })
  })
  await startSession(user.id)
  return json(toMe(user), { status: 201 })
})
