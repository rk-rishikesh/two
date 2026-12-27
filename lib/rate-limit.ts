import 'server-only'
import { createHash } from 'node:crypto'
import { headers } from 'next/headers'
import { db } from '@/lib/db'
import { env } from '@/lib/env'
import { ApiError } from '@/lib/http'

export type Limit = { name: string; max: number; windowSeconds: number }

/** Room for trying things out under `pnpm dev`. Pictures cost real money, so even that has an end. */
const trying = process.env.NODE_ENV === 'development'

export const LIMITS = {
  // Per address, and loose, because a whole mobile carrier can share one.
  newSession: { name: 'session', max: 60, windowSeconds: 3600 },
  chat: { name: 'chat', max: 20, windowSeconds: 60 },
  /** Far past the free messages. Only here to stop a script. */
  chatDaily: { name: 'chat-day', max: 1000, windowSeconds: 86_400 },
  /** Choices written for a date. After that they are the ready-made ones. */
  moves: { name: 'moves', max: 400, windowSeconds: 86_400 },
  /** Replies a day from the dear models. After that, the everyday one answers. */
  moment: { name: 'moment', max: 8, windowSeconds: 86_400 },
  /** Snaps a day drawn from scratch. After that they come from the ones drawn ahead of time. */
  drawn: { name: 'drawn', max: trying ? 200 : 10, windowSeconds: 86_400 },
  /** Stories a day made for one person. After that they see the town's. */
  story: { name: 'story', max: 3, windowSeconds: 86_400 },
  /** The whole town's, however many people look. Twenty-six people post four times a day. */
  townStory: { name: 'town-story', max: 110, windowSeconds: 86_400 },
  /** Tables sat down at. The residents say something about it each time. */
  table: { name: 'table', max: 20, windowSeconds: 600 },
  /** Accusations. There are two a week anyway. */
  accuse: { name: 'accuse', max: 10, windowSeconds: 600 },
  /** Comments everybody can read. */
  comment: { name: 'comment', max: 8, windowSeconds: 300 },
  commentDaily: { name: 'comment-day', max: 80, windowSeconds: 86_400 },
  /** How many of them residents answer. */
  commentAnswer: { name: 'comment-answer', max: 40, windowSeconds: 86_400 },
  heart: { name: 'heart', max: 120, windowSeconds: 600 },
  vote: { name: 'vote', max: 20, windowSeconds: 600 },
  storyAsk: { name: 'story-ask', max: 60, windowSeconds: 600 },
  /** Texts a day from characters who write first, all of them together. */
  textFirst: { name: 'text-first', max: 2, windowSeconds: 86_400 },
  /** Voice notes a day. They cost more than the words in them. */
  voice: { name: 'voice', max: 3, windowSeconds: 86_400 },
  /** People made in a day, other faces included. Each costs a few cents. */
  make: { name: 'make', max: 6, windowSeconds: 86_400 },
  /** The same for everyone behind one address, since a new guest is one tap away. */
  makeAddress: { name: 'make-address', max: 20, windowSeconds: 86_400 },
  /** And for the whole town, so the bill has a ceiling. */
  makeTown: { name: 'make-town', max: 400, windowSeconds: 86_400 },
  makeFast: { name: 'make-fast', max: 4, windowSeconds: 60 },
  moreMessages: { name: 'more', max: 20, windowSeconds: 600 },
  draw: { name: 'draw', max: 20, windowSeconds: 600 },
  snapRequest: { name: 'snap', max: trying ? 60 : 10, windowSeconds: 600 },
  checkout: { name: 'checkout', max: 10, windowSeconds: 600 },
  authCode: { name: 'auth-code', max: 5, windowSeconds: 3600 },
  authTry: { name: 'auth-try', max: 20, windowSeconds: 3600 },
} satisfies Record<string, Limit>

/** Counts in Postgres so limits hold across instances. */
async function count(limit: Limit, subject: string) {
  const now = Date.now()
  const windowMs = limit.windowSeconds * 1000
  const windowStart = new Date(Math.floor(now / windowMs) * windowMs)
  const key = `${limit.name}:${subject}`
  const [{ count: hits }] = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateBucket" ("key", "windowStart", "count") VALUES (${key}, ${windowStart}, 1)
    ON CONFLICT ("key", "windowStart") DO UPDATE SET "count" = "RateBucket"."count" + 1
    RETURNING "count"`
  if (hits === 1) {
    // First hit of a window is a cheap moment to drop yesterday's rows.
    await db.rateBucket.deleteMany({ where: { windowStart: { lt: new Date(now - 2 * 86_400_000) } } })
  }
  return { over: hits > limit.max, retryAfterSeconds: Math.max(1, Math.ceil((windowStart.getTime() + windowMs - now) / 1000)) }
}

/** For limits that change what someone gets instead of turning them away. */
export const isWithin = async (limit: Limit, subject: string) => !(await count(limit, subject)).over

export async function enforceLimit(limit: Limit, subject: string) {
  const { over, retryAfterSeconds } = await count(limit, subject)
  if (over) {
    throw new ApiError(429, 'slow_down', 'Slow down a little. Try again in a moment.', { retryAfterSeconds })
  }
}

/** Hashed, so the table never holds an address. Trustworthy only behind a proxy that sets the header. */
export async function clientAddress(): Promise<string> {
  const list = await headers()
  const address = list.get('x-forwarded-for')?.split(',')[0]?.trim() || list.get('x-real-ip') || 'local'
  return createHash('sha256').update(`${env.sessionSecret}:${address}`).digest('base64url').slice(0, 22)
}
