import 'server-only'
import { env } from '@/lib/env'
import { CHUTES_JOBS } from './chutes'

/**
 * Which models do which job, best first. Most lines are small talk, and a cheap model is good at
 * small talk. The dear ones are for the few messages people remember.
 *
 * Roughly, per 1,000 messages in December 2026: safety $0.02, friendly $0.07, the
 * moments $2.20.
 */
export const FRIENDLY = ['DeepSeek V4.1 Flash 1214', 'DeepSeek V4.1 Flash', 'GLM 5.3 Flash', 'Gemma 4 31B it'] as const

export const JOBS = {
  friendly: FRIENDLY,
  friendlyMoment: ['Claude Sonnet 5.6', 'Claude Haiku 5.5', ...FRIENDLY],
  /** Plans what people post, and what is in it. */
  town: FRIENDLY,
  /** Writes a whole person, once. They will be read for weeks, so this one is worth a cent or two. */
  people: ['Claude Sonnet 5.6', 'Claude Haiku 5.5', ...FRIENDLY],
  safety: ['DeepSeek V4.1 Flash 1214', 'Claude Haiku 5.5', 'Gemma 4 31B it'],
  /** Looks at finished pictures, so only models that can see. */
  look: ['Gemma 4 31B it', 'Qwen3 VL 30B A3B Instruct', 'Claude Haiku 5.5'],
} as const satisfies Record<string, readonly string[]>
export type Job = keyof typeof JOBS | 'life' | 'mystery'

/**
 * Writes the residents' own lives, all day long. Only ever at sellers charging $0, each of which
 * gives away 40 to 250 requests a day. So when one has had enough, the next one carries on. What
 * they are sent is made up: nothing a user wrote goes to them.
 */
export const LIFE = ['GLM 5.3 Flash', 'Gemma 4 31B it', 'DeepSeek V4 Flash', 'Gemma 4 26B A4B it', 'Mistral Small 3.2 24B Instruct', 'GPT OSS 120B', 'Nemotron 3.5 Lightning', 'NVIDIA Nemotron 3.5 Lightning 30B A3B'] as const

/** The one that writes well enough to be asked again before anyone else is. */
export const LIFE_FIRST = LIFE.slice(0, 1)

/** What decides whether something may be shown. Never handed to a model somebody typed in for chatting. */
const JUDGES: readonly Job[] = ['safety', 'look']

/** Undefined when the operator chose the models or another provider, whose ids these are not. */
export function modelsFor(job: Job): readonly string[] | undefined {
  if (env.provider === 'chutes') return env.llmModels.length && !JUDGES.includes(job) ? env.llmModels : CHUTES_JOBS[job]
  if (env.llmModels.length || (env.provider && env.provider !== 'antseed')) return undefined
  // On Antseed the town only ever uses sellers who charge nothing, see `ask` in lib/life/writer.ts.
  return job === 'life' || job === 'mystery' ? LIFE : JOBS[job]
}

/** For `complete`: the models, and the job they are doing. */
export const forJob = (job: Job) => ({ job, models: modelsFor(job) })
