import 'server-only'
import { streamCompletion } from './chat-completions'
import { mockReply } from './mock'
import type { Job } from './jobs'
import { resolveProvider, type Byok } from './provider'
import { startCall } from './usage'
import { LlmError, type ChatRequest, type Target } from './types'

export { forJob, modelsFor, type Job } from './jobs'
export { thinkingAbout } from './usage'
export { aiMode, byokSchema, type Byok } from './provider'
export { LlmError } from './types'

/** Models that just failed sit out for a while instead of slowing down every message. */
const globalCooldowns = globalThis as unknown as { llmCooldowns?: Map<string, number> }
const cooldowns = (globalCooldowns.llmCooldowns ??= new Map())

const COOLDOWN_MS: Partial<Record<LlmError['code'], number>> = {
  model_unavailable: 15 * 60_000,
  rate_limited: 60_000,
  budget: 5 * 60_000,
  timeout: 60_000,
  empty: 60_000,
  unavailable: 30_000,
}
const MAX_COOLDOWN_MS = 60 * 60_000
/** Past this, more waiting is worse than an honest error. */
const GIVE_UP_MS = 30_000

const cooldownKey = (target: Target) => `${target.baseUrl}|${target.model}`

function order(targets: Target[]): Target[] {
  const now = Date.now()
  const ready = targets.filter((target) => (cooldowns.get(cooldownKey(target)) ?? 0) <= now)
  if (ready.length) return ready
  // Everything is resting: try whichever was due back first rather than refuse outright.
  return [...targets].sort((a, b) => cooldowns.get(cooldownKey(a))! - cooldowns.get(cooldownKey(b))!).slice(0, 2)
}

type Options = { byok?: Byok; /** What it is for. */ job?: Job; models?: readonly string[]; /** Only these, and only where they cost nothing. */ free?: readonly string[]; mock: { slug: string; turn: number } | null }

/**
 * Streams visible text from the first model that answers. Once text has been yielded there is no
 * switching: a second model would not continue the same sentence.
 */
export async function* streamChat(request: ChatRequest, options: Options): AsyncGenerator<string> {
  const provider = resolveProvider(options.byok)
  if (provider.kind === 'mock') {
    if (!options.mock) throw new LlmError('not_configured', 'Demo mode has no model to ask', true)
    yield* mockReply(options.mock.slug, options.mock.turn)
    return
  }

  const targets = options.free ? ((await provider.freeRoutes?.(options.free)) ?? []) : await provider.routes(options.byok ? undefined : options.models, options.job)
  if (!targets.length) {
    throw new LlmError('model_unavailable', 'None of the configured models has a seller within the price cap', true)
  }

  const startedAt = Date.now()
  let lastError: LlmError | undefined
  const ready = order(targets)
  // The first choice may be resting after a failure. Then whoever answers is still a stand-in.
  const skipped = targets.indexOf(ready[0])
  for (const [attempt, target] of ready.entries()) {
    if (lastError && Date.now() - startedAt > GIVE_UP_MS) break
    let started = false
    // A visitor's own key is theirs to count.
    const call = options.byok ? null : await startCall({ job: options.job, target, request, attempt: attempt + skipped })
    let outcome: LlmError['code'] | 'stopped' | undefined = 'stopped'
    try {
      for await (const text of streamCompletion(target, request, call?.onUsage)) {
        started = true
        call?.onText(text)
        yield text
      }
      outcome = undefined
      cooldowns.delete(cooldownKey(target))
      return
    } catch (error) {
      if (!(error instanceof LlmError)) throw error
      outcome = error.code
      if (!options.byok) console.warn(`[llm] ${target.model}: ${error.message}`)
      const rest = COOLDOWN_MS[error.code]
      if (rest && !error.fatal) {
        cooldowns.set(cooldownKey(target), Date.now() + Math.min(error.retryAfterMs ?? rest, MAX_COOLDOWN_MS))
      }
      if (started || error.fatal) throw error
      lastError = error
    } finally {
      await call?.end(outcome)
    }
  }
  throw lastError ?? new LlmError('unavailable', 'No model answered')
}

export async function complete(request: ChatRequest, options: Omit<Options, 'mock'>): Promise<string> {
  let text = ''
  for await (const delta of streamChat(request, { ...options, mock: null })) text += delta
  return text.trim()
}
