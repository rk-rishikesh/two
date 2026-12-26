import { answer, receive } from '@/lib/chat'
import { addCredits } from '@/lib/credits'
import { db } from '@/lib/db'
import type { User } from '@/lib/generated/prisma/client'
import { bond, getInbox, getThread } from '@/lib/matches'
import { WELCOME_CREDITS } from '@/lib/pricing'
import type { ChatEvent, MessageDto, SnapDto } from '@/lib/types'

/** Every test gets its own guests, so nothing has to be cleaned up between them. */
export async function guest(credits: number = WELCOME_CREDITS): Promise<User> {
  return db.$transaction(async (tx) => {
    const { id } = await tx.user.create({ data: { ageConfirmedAt: new Date(), timezone: 'UTC' } })
    if (credits) await addCredits(tx, { userId: id, amount: credits, reason: 'WELCOME' })
    return tx.user.findUniqueOrThrow({ where: { id } })
  })
}

export async function bonded(slug = 'walt', credits?: number) {
  const user = await guest(credits)
  await bond(user, slug)
  const [hello, voice] = (await getThread(user, slug)).messages
  return { user, hello, voice }
}

export const snapsOf = async (user: User, slug = 'walt'): Promise<SnapDto[]> =>
  (await getThread(user, slug)).messages.flatMap((message) => (message.snap ? [message.snap] : []))

export const rowOf = async (user: User, slug = 'walt') => (await getInbox(user)).find((row) => row.slug === slug)!

export const creditsOf = async (user: User) => (await db.user.findUniqueOrThrow({ where: { id: user.id } })).credits
export const ledgerOf = (user: User) => db.creditTransaction.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'asc' } })

/** Says something and collects everything that comes back. */
export async function say(user: User, text: string, { slug = 'walt', watching = true } = {}) {
  const received = await receive(user, slug, { text })
  if ('blocked' in received) return { events: [received.blocked] as ChatEvent[], reply: undefined, mine: undefined }
  const events: ChatEvent[] = [received.ack]
  await answer(received.turn, { emit: (event) => events.push(event), isWatching: () => watching })
  const done = events.find((event) => event.type === 'done')
  return { events, mine: received.ack.message, reply: done?.message as MessageDto | undefined }
}

export const refusal = (work: Promise<unknown>) => work.then(() => null, (error: { status?: number; code?: string }) => ({ status: error.status, code: error.code }))
