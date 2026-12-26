import 'server-only'
import { env } from '@/lib/env'
import { CHUTES_JOBS } from './chutes'
import type { Job } from './types'

export type { Job } from './types'

/** What decides whether something may be shown. Never handed to a model somebody typed in for chatting. */
const JUDGES: readonly Job[] = ['safety', 'look']

/** Which models do a job, best first: see lib/llm/chutes.ts. Undefined on another provider, whose ids these are not. */
export function modelsFor(job: Job): readonly string[] | undefined {
  if (env.provider !== 'chutes') return undefined
  return env.llmModels.length && !JUDGES.includes(job) ? env.llmModels : CHUTES_JOBS[job]
}

/** For `complete`: the models, and the job they are doing. */
export const forJob = (job: Job) => ({ job, models: modelsFor(job) })
