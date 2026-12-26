import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { cookies, headers } from 'next/headers'
import { db } from '@/lib/db'
import { env } from '@/lib/env'
import type { User } from '@/lib/generated/prisma/client'
import { ApiError } from '@/lib/http'
import { LOCKED_STRIKES, LOCKED_UNDERAGE } from '@/lib/safety/messages'

const COOKIE = 'sw_session'
const YEAR_SECONDS = 60 * 60 * 24 * 365
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

const sign = (userId: string) => createHmac('sha256', env.sessionSecret).update(`session:${userId}`).digest('base64url')

export async function sessionUserId(): Promise<string | null> {
  const value = (await cookies()).get(COOKIE)?.value
  const [userId, signature] = value?.split('.') ?? []
  if (!userId || !signature || !UUID.test(userId)) return null
  const expected = Buffer.from(sign(userId))
  const given = Buffer.from(signature)
  return given.length === expected.length && timingSafeEqual(given, expected) ? userId : null
}

export async function startSession(userId: string) {
  const https = (await headers()).get('x-forwarded-proto')?.split(',')[0] === 'https'
  ;(await cookies()).set(COOKIE, `${userId}.${sign(userId)}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: https,
    path: '/',
    maxAge: YEAR_SECONDS,
  })
}

export async function findSessionUser(): Promise<User | null> {
  const userId = await sessionUserId()
  return userId ? db.user.findUnique({ where: { id: userId } }) : null
}

export const lockMessage = (user: Pick<User, 'minorsStrikes'>) => (user.minorsStrikes >= 3 ? LOCKED_STRIKES : LOCKED_UNDERAGE)

export async function requireUser(): Promise<User> {
  const user = await findSessionUser()
  if (!user) throw new ApiError(401, 'no_session', 'Come into town first.')
  if (user.lockedAt) throw new ApiError(403, 'locked', lockMessage(user))
  return user
}

/** For the parts that are 18+: private chats, sitting down with people, making them, and the pictures they send. */
export async function requireAdult(): Promise<User> {
  const user = await requireUser()
  if (!user.ageConfirmedAt) throw new ApiError(403, 'age_required', 'Chats are for people who are 18 or over.')
  return user
}
