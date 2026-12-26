import 'server-only'
import { AsyncLocalStorage } from 'node:async_hooks'
import { db } from '@/lib/db'
import { env } from '@/lib/env'
import type { Job } from './jobs'
import type { Book } from './chutes-media'
import { LlmError, type ChatRequest, type Target, type Usage } from './types'

/**
 * Who did the thinking, how long it took and what it cost. One row for each call, kept without a
 * word of what was asked or answered, and without saying which user it was for.
 */

/** What the calls made inside are for: "scene:<id>", "case:<id>". */
const about = new AsyncLocalStorage<string>()
export const thinkingAbout = <T>(subject: string, work: () => Promise<T>): Promise<T> => about.run(subject, work)

/** Jobs that run all day whether or not anybody is there. They get a limit of their own. */
const TOWN_JOBS: readonly (Job | undefined)[] = ['life', 'mystery']

export const today = (now = new Date()) => now.toISOString().slice(0, 10)

export const limits = () => ({ all: env.chutesDailyUsd, town: env.townDailyUsd })
type Scope = keyof ReturnType<typeof limits>

/** Takes the money out before the call is made. One statement, so many servers at once still cannot pass the limit. */
async function reserve(day: string, scope: Scope, usd: number): Promise<boolean> {
  const limit = limits()[scope]
  if (usd > limit) return false
  const rows = await db.$queryRaw<unknown[]>`
    INSERT INTO "LlmSpend" ("day", "scope", "usd") VALUES (${day}, ${scope}, ${usd})
    ON CONFLICT ("day", "scope") DO UPDATE SET "usd" = "LlmSpend"."usd" + ${usd} WHERE "LlmSpend"."usd" + ${usd} <= ${limit}
    RETURNING 1`
  return rows.length > 0
}
const giveBack = (day: string, scope: Scope, usd: number) => db.$executeRaw`UPDATE "LlmSpend" SET "usd" = GREATEST(0, "usd" - ${usd}) WHERE "day" = ${day} AND "scope" = ${scope}`

const PICTURE_TOKENS = 1500
/** On the high side: English is nearer four characters to a token. */
const tokensIn = ({ messages }: ChatRequest) =>
  messages.reduce((sum, { content }) => sum + 8 + (typeof content === 'string' ? Math.ceil(content.length / 3) : content.reduce((all, part) => all + (part.type === 'text' ? Math.ceil(part.text.length / 3) : PICTURE_TOKENS), 0)), 0)

const costOf = ({ price }: Target, input: number, output: number) => (price ? (input * price.input + output * price.output) / 1_000_000 : null)

async function hold(day: string, scopes: Scope[], most: number): Promise<Scope[]> {
  const held: Scope[] = []
  for (const scope of scopes) {
    if (await reserve(day, scope, most)) {
      held.push(scope)
      continue
    }
    for (const other of held) await giveBack(day, other, most)
    throw new LlmError('budget', `Today's ${scope === 'town' ? 'town' : 'total'} spending limit is reached`, true)
  }
  return held
}

/** The same for a picture or a voice, which cost by the second. Waiting in line is counted too, so this is on the high side. */
export const bookMedia: Book = async ({ job, model, attempt, usdPerSecond, withinMs }) => {
  const subject = about.getStore() ?? null
  const day = today()
  const most = (withinMs / 1000) * usdPerSecond
  const held = await hold(day, ['all'], most)
  const startedAt = Date.now()
  return {
    async end(error) {
      const tookMs = Date.now() - startedAt
      const usd = error && !['timeout', 'empty'].includes(error) ? 0 : Math.min(most, (tookMs / 1000) * usdPerSecond)
      try {
        for (const scope of held) await giveBack(day, scope, most - usd)
        await db.llmCall.create({ data: { job, subject, provider: 'chutes', model, attempt, ok: !error, error, firstMs: null, tookMs, inputTokens: 0, outputTokens: 0, usd, isEstimate: true } })
      } catch (problem) {
        console.warn('[usage]', problem instanceof Error ? problem.name : 'could not be kept')
      }
    },
  }
}

/** Follows one call from start to finish. Throws when there is no money left for it today. */
export async function startCall({ job, target, request, attempt }: { job?: Job; target: Target; request: ChatRequest; /** 0 for the first choice. */ attempt: number }) {
  const subject = about.getStore() ?? null
  const day = today()
  const guess = tokensIn(request)
  const most = costOf(target, guess, request.maxTokens)
  const scopes: Scope[] = most === null ? [] : TOWN_JOBS.includes(job) ? ['town', 'all'] : ['all']
  const held = await hold(day, scopes, most ?? 0)

  const startedAt = Date.now()
  let firstMs: number | null = null
  let written = 0
  let usage: Usage | undefined
  return {
    onUsage: (latest: Usage) => void (usage = latest),
    onText: (text: string) => {
      firstMs ??= Date.now() - startedAt
      written += text.length
    },
    /** `error` is why it failed. Never throws: keeping books must not break a chat. */
    async end(error?: LlmError['code'] | 'stopped') {
      // Turned away at the door costs nothing. A call that was cut off may still have run to its end.
      const wasRefused = error !== undefined && !['timeout', 'stopped', 'empty'].includes(error) && !written
      const inputTokens = usage?.input ?? (wasRefused ? 0 : guess)
      const outputTokens = usage?.output ?? (wasRefused ? 0 : error ? request.maxTokens : Math.ceil(written / 3))
      const usd = costOf(target, inputTokens, outputTokens)
      try {
        if (most !== null && usd !== null) for (const scope of held) await giveBack(day, scope, most - usd)
        await db.llmCall.create({
          data: { job: job ?? 'other', subject, provider: target.provider ?? 'other', model: target.model.replace(/^[0-9a-f]{40}@/i, ''), attempt, ok: !error, error, firstMs, tookMs: Date.now() - startedAt, inputTokens, outputTokens, usd, isEstimate: !usage && !wasRefused },
        })
      } catch (problem) {
        console.warn('[usage]', problem instanceof Error ? problem.name : 'could not be kept')
      }
    },
  }
}
