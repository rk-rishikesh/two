import 'server-only'
import type { Tx } from '@/lib/db'
import type { CreditReason } from '@/lib/generated/prisma/enums'
import { ApiError } from '@/lib/http'
import { balanceOf, CREDITS_FREE } from '@/lib/pricing'

/**
 * The credit ledger. Always called inside a transaction, so the balance and its ledger row land
 * together or not at all.
 */

type Entry = {
  userId: string
  amount: number
  reason: CreditReason
  ref?: string
  /** Same key, same event: the second attempt fails the whole transaction. */
  idempotencyKey?: string
}

function assertAmount(amount: number) {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error(`Credit amounts are positive integers, got ${amount}`)
}

export async function addCredits(tx: Tx, { userId, amount, reason, ref, idempotencyKey }: Entry): Promise<number> {
  assertAmount(amount)
  const { credits } = await tx.user.update({ where: { id: userId }, data: { credits: { increment: amount } }, select: { credits: true } })
  await tx.creditTransaction.create({ data: { userId, amount, balanceAfter: credits, reason, ref, idempotencyKey } })
  return balanceOf(credits)
}

export async function deductCredits(tx: Tx, { userId, amount, reason, ref, idempotencyKey }: Entry): Promise<number> {
  assertAmount(amount)
  if (CREDITS_FREE) return balanceOf(0)
  // The balance check and the write are one statement, so two spends at once cannot both pass.
  const [updated] = await tx.user.updateManyAndReturn({
    where: { id: userId, credits: { gte: amount } },
    data: { credits: { decrement: amount } },
    select: { credits: true },
  })
  if (!updated) throw new ApiError(402, 'insufficient_credits', `That takes ${amount} credits.`, { needed: amount })
  await tx.creditTransaction.create({ data: { userId, amount: -amount, balanceAfter: updated.credits, reason, ref, idempotencyKey } })
  return updated.credits
}
