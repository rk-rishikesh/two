import 'server-only'
import { db } from '@/lib/db'
import { env } from '@/lib/env'
import type { LlmCall, User } from '@/lib/generated/prisma/client'
import { aiMode } from '@/lib/llm'
import { CHUTES_SUBNET } from '@/lib/llm/chutes'
import { limits, today } from '@/lib/llm/usage'
import type { ThinkingDto, ThoughtDto } from '@/lib/types'

/** Which model did the thinking, how long it took and what it cost. For anybody to look at. */
const toThought = ({ id, job, model, provider, attempt, ok, error, firstMs, tookMs, inputTokens, outputTokens, usd, isEstimate, createdAt }: LlmCall): ThoughtDto => ({
  id, job, model, provider, stoodIn: ok && attempt > 0, ok, error, firstMs, tookMs, inputTokens, outputTokens, usd, isEstimate, at: createdAt.toISOString(),
})

const callsFor = async (subject: string) => (await db.llmCall.findMany({ where: { subject }, orderBy: [{ createdAt: 'asc' }, { attempt: 'asc' }] })).map(toThought)

export const thoughtsOnScene = (id: string) => callsFor(`scene:${id}`)

/** Only for whoever asked it. */
export async function thoughtsOnQuestion(user: Pick<User, 'id'>, id: string): Promise<ThoughtDto[]> {
  const mine = await db.caseQuestion.findFirst({ where: { id, userId: user.id }, select: { id: true } })
  return mine ? callsFor(`question:${id}`) : []
}

type Row = { model: string; calls: number; failed: number; rescued: number; tookMs: number | null; tokens: number; usd: number }

export async function thinkingToday(): Promise<ThinkingDto> {
  const day = today()
  const midnight = new Date(`${day}T00:00:00Z`)
  const [rows, work, recent, spend] = await Promise.all([
    db.$queryRaw<Row[]>`
      SELECT "model", COUNT(*)::int AS "calls", COUNT(*) FILTER (WHERE NOT "ok")::int AS "failed", COUNT(*) FILTER (WHERE "ok" AND "attempt" > 0)::int AS "rescued",
        PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY "tookMs") FILTER (WHERE "ok") AS "tookMs", SUM("inputTokens" + "outputTokens")::float8 AS "tokens", COALESCE(SUM("usd"), 0)::float8 AS "usd"
      FROM "LlmCall" WHERE "createdAt" >= ${midnight} GROUP BY "model" ORDER BY "calls" DESC, "model"`,
    db.$queryRaw<{ model: string; job: string; hour: number; calls: number }[]>`
      SELECT "model", "job", EXTRACT(HOUR FROM "createdAt")::int AS "hour", COUNT(*)::int AS "calls"
      FROM "LlmCall" WHERE "createdAt" >= ${midnight} GROUP BY 1, 2, 3`,
    db.llmCall.findMany({ where: { job: { in: ['life', 'mystery'] } }, orderBy: { createdAt: 'desc' }, take: 12 }),
    db.llmSpend.findMany({ where: { day } }),
  ])
  const sum = (key: 'calls' | 'failed' | 'rescued' | 'tokens' | 'usd') => rows.reduce((total, row) => total + row[key], 0)
  const isPaid = env.provider === 'chutes'
  const spent = (scope: string) => spend.find((row) => row.scope === scope)?.usd ?? 0
  const { all, town } = limits()
  const workOf = (model: string) => {
    const mine = work.filter((row) => row.model === model)
    const jobs = new Map<string, number>()
    const hours = Array.from({ length: new Date().getUTCHours() + 1 }, () => 0)
    for (const { job, hour, calls } of mine) {
      jobs.set(job, (jobs.get(job) ?? 0) + calls)
      if (hour < hours.length) hours[hour] += calls
    }
    return { jobs: [...jobs].map(([job, calls]) => ({ job, calls })).sort((a, b) => b.calls - a.calls), hours }
  }
  return {
    provider: aiMode() === 'live' ? (env.provider ?? null) : null,
    subnet: isPaid ? CHUTES_SUBNET : null,
    hippius: Boolean(env.hippius),
    today: { calls: sum('calls'), failed: sum('failed'), rescued: sum('rescued'), tokens: sum('tokens'), usd: sum('usd') },
    budget: isPaid ? { all: { spent: spent('all'), limit: all }, town: { spent: spent('town'), limit: town } } : null,
    models: rows.map(({ model, calls, failed, tookMs, tokens, usd }) => ({ model, calls, failed, tookMs: Math.round(tookMs ?? 0), tokens, usd, ...workOf(model) })),
    recent: recent.map((call) => ({ ...toThought(call), scene: call.subject?.startsWith('scene:') ? call.subject.slice(6) : null })),
  }
}
