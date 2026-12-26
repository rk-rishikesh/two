import 'server-only'
import { deductCredits } from '@/lib/credits'
import { db, type Tx } from '@/lib/db'
import type { User } from '@/lib/generated/prisma/client'
import { ApiError } from '@/lib/http'
import { FREE_MESSAGES, MESSAGE_PACK } from '@/lib/pricing'
import { dayIn } from '@/lib/streaks'
import type { AllowanceDto } from '@/lib/types'

type Counted = Pick<User, 'timezone' | 'chatDay' | 'chatUsed' | 'paidMessages'>

export const allowanceOf = (user: Counted, now = new Date()): AllowanceDto => ({
  free: Math.max(0, FREE_MESSAGES - (user.chatDay === dayIn(user.timezone, now) ? user.chatUsed : 0)),
  paid: user.paidMessages,
})

/** Today's free ones go first. Each check and its write are one statement, so two tabs cannot share the last one. */
export async function spendMessage(tx: Tx, user: Pick<User, 'id' | 'timezone'>, now: Date): Promise<AllowanceDto> {
  const day = dayIn(user.timezone, now)
  const { id } = user
  const freeOne = async () => (await tx.user.updateManyAndReturn({ where: { id, chatDay: day, chatUsed: { lt: FREE_MESSAGES } }, data: { chatUsed: { increment: 1 } } }))[0]
  const spent =
    (await freeOne()) ??
    (await tx.user.updateManyAndReturn({ where: { id, OR: [{ chatDay: null }, { chatDay: { not: day } }] }, data: { chatDay: day, chatUsed: 1 } }))[0] ??
    // Another chat started the day in between.
    (await freeOne()) ??
    (await tx.user.updateManyAndReturn({ where: { id, paidMessages: { gt: 0 } }, data: { paidMessages: { decrement: 1 } } }))[0]
  if (!spent) throw new ApiError(402, 'daily_limit', `That’s your ${FREE_MESSAGES} free messages for today. You get ${FREE_MESSAGES} more tomorrow.`)
  return allowanceOf(spent, now)
}

export function buyMessages(user: User): Promise<{ credits: number; allowance: AllowanceDto }> {
  return db.$transaction(async (tx) => {
    const credits = await deductCredits(tx, { userId: user.id, amount: MESSAGE_PACK.credits, reason: 'MESSAGES' })
    const updated = await tx.user.update({ where: { id: user.id }, data: { paidMessages: { increment: MESSAGE_PACK.messages } } })
    return { credits, allowance: allowanceOf(updated) }
  })
}
