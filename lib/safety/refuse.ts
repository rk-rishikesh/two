import 'server-only'
import type { User } from '@/lib/generated/prisma/client'
import { recordViolation, type Decision } from '@/lib/safety'
import { LOCKED_STRIKES, LOCKED_UNDERAGE, REFUSALS } from '@/lib/safety/messages'
import type { ChatEvent } from '@/lib/types'

export type Blocked = Extract<ChatEvent, { type: 'blocked' }>
export type Refusal = Extract<Decision, { ok: false }>

/** Logs it, and says what the user gets to see instead of an answer. */
export async function refuse(user: User, decision: Refusal): Promise<Blocked> {
  const { locked } = await recordViolation(user.id, decision, 'INPUT')
  return {
    type: 'blocked',
    by: 'user',
    reason: decision.category,
    message: locked ? (decision.underage ? LOCKED_UNDERAGE : LOCKED_STRIKES) : REFUSALS[decision.category],
    support: decision.category === 'SELF_HARM',
    locked,
  }
}
