import { env } from '@/lib/env'
import type { Job } from './jobs'
import type { Target } from './types'

/**
 * Chutes, subnet 64 on Bittensor: open-weight models run by miners, spoken to over the same wire
 * format as everybody else. This file knows which model does which job there, what it costs, and
 * whether it is there today.
 */
export const CHUTES_URL = 'https://llm.chutes.ai/v1'
export const CHUTES_SUBNET = 64

const DEEPSEEK = 'deepseek-ai/DeepSeek-V4.1-Flash-1214-TEE'
const GEMMA = 'google/gemma-4-31B-turbo-TEE'
const GEMMA_SMALL = 'google/gemma-4-26B-A4B-it-TEE'
const QWEN = 'Qwen/Qwen3.8-27B-TEE'
const GLM = 'zai-org/GLM-5.3'

/**
 * Best first, and never fewer than two: models come and go on a subnet, and the town should not
 * notice. The residents' own days are thousands of small calls, so they go to the cheapest model
 * that writes well. The dear one writes a single mystery a week.
 */
export const CHUTES_JOBS = {
  friendly: [DEEPSEEK, GEMMA, GEMMA_SMALL],
  friendlyMoment: [DEEPSEEK, GEMMA, GEMMA_SMALL],
  town: [DEEPSEEK, GEMMA],
  people: [DEEPSEEK, GEMMA],
  safety: [DEEPSEEK, GEMMA],
  look: [GEMMA, QWEN],
  life: [GEMMA_SMALL, GEMMA],
  mystery: [GLM, DEEPSEEK],
} as const satisfies Record<Job, readonly [string, string, ...string[]]>

/** These are only ever sent things the town made up. Everything else may hold a user's words, and goes to confidential hardware (TEE) or nowhere. */
const MADE_UP: readonly Job[] = ['life', 'mystery']
export const isPrivateJob = (job: Job | undefined) => !job || !MADE_UP.includes(job)

/** USD per million tokens, December 2026. For when the live list cannot be read. */
const KNOWN: Record<string, { input: number; output: number }> = {
  [DEEPSEEK]: { input: 0.55, output: 1.4 },
  [GEMMA]: { input: 0.12, output: 0.37 },
  [GEMMA_SMALL]: { input: 0.04, output: 0.146 },
  [QWEN]: { input: 0.075, output: 1.56 },
  [GLM]: { input: 1.225, output: 3.85 },
}
/** A model nobody knows the price of counts as a dear one, so a spending limit still means something. */
const UNKNOWN = { input: 5, output: 15 }

type Listed = { id: string; pricing?: { prompt?: number; completion?: number }; confidential_compute?: boolean; input_modalities?: string[] }

const FRESH_MS = 10 * 60_000
const RETRY_MS = 60_000
type Cache = { at: number; models: Map<string, Listed> | null; loading: Promise<void> | null }
const shared = globalThis as unknown as { chutesModels?: Cache }

async function load(cache: Cache) {
  try {
    const response = await fetch(`${CHUTES_URL}/models`, { signal: AbortSignal.timeout(10_000), cache: 'no-store' })
    const body = response.ok ? ((await response.json()) as { data?: Listed[] }) : null
    if (body?.data?.length) cache.models = new Map(body.data.map((model) => [model.id, model]))
  } catch {
    // The last list, or the names above, will do until the next try.
  }
  cache.at = Date.now()
  cache.loading = null
}

/** What is on the subnet right now. An old list is used while a new one loads. */
async function listed(): Promise<Map<string, Listed> | null> {
  const cache = (shared.chutesModels ??= { at: 0, models: null, loading: null })
  if (!cache.loading && Date.now() - cache.at > (cache.models ? FRESH_MS : RETRY_MS)) cache.loading = load(cache)
  if (!cache.models) await cache.loading
  return cache.models
}
/** For tests. */
export const forgetChutes = () => void delete shared.chutesModels

const isConfidential = (id: string, model?: Listed) => (model ? model.confidential_compute === true : id.endsWith('-TEE'))

export async function chutesRoutes(wanted: readonly string[], job?: Job): Promise<Target[]> {
  const models = await listed()
  return wanted
    .filter((id) => !models || models.has(id))
    .filter((id) => !isPrivateJob(job) || isConfidential(id, models?.get(id)))
    .map((id) => {
      const live = models?.get(id)?.pricing
      const price = typeof live?.prompt === 'number' && typeof live.completion === 'number' ? { input: live.prompt, output: live.completion } : (KNOWN[id] ?? UNKNOWN)
      return { provider: 'chutes', baseUrl: CHUTES_URL, apiKey: env.chutesApiKey, model: id, price }
    })
}

/** Which models each job has today, and which it is missing. Null when the list cannot be read. */
export async function chutesHealth(): Promise<{ job: Job; ready: string[]; gone: string[] }[] | null> {
  const models = await listed()
  if (!models) return null
  return Promise.all(
    (Object.keys(CHUTES_JOBS) as Job[]).map(async (job) => {
      const ready = (await chutesRoutes(CHUTES_JOBS[job], job)).map(({ model }) => model)
      return { job, ready, gone: CHUTES_JOBS[job].filter((id) => !ready.includes(id)) }
    }),
  )
}

/** Run when the server starts, so a model that left the subnet shows up in the log and not in a chat. */
export async function checkChutes() {
  if (env.provider !== 'chutes') return
  const health = await chutesHealth()
  if (!health) return console.warn('[chutes] could not read the model list. Using the usual names until it answers.')
  for (const { job, ready, gone } of health) {
    if (!ready.length) console.error(`[chutes] ${job}: no model left. Pick new ones in lib/llm/chutes.ts`)
    else if (gone.length) console.warn(`[chutes] ${job}: ${gone.join(', ')} not on the subnet, using ${ready[0]}`)
  }
  if (health.every(({ gone }) => !gone.length)) console.info(`[chutes] every job has all its models (${health.length} jobs, subnet ${CHUTES_SUBNET})`)
}
