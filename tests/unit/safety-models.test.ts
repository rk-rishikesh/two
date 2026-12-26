import { expect, it } from 'vitest'
import { SUPPORT_LINES } from '@/lib/safety/messages'
import { CHUTES_JOBS, isPrivateJob } from '@/lib/llm/chutes'
import { JOBS, type Job } from '@/lib/llm/jobs'

it('never lets an uncensored model rule on safety or on pictures', () => {
  for (const model of [...JOBS.safety, ...JOBS.look, ...Object.values(CHUTES_JOBS).flat()]) expect(model).not.toMatch(/uncensored|abliterated|unrestricted|heretic/i)
})
it('always has somewhere to send people who need help', () => expect(SUPPORT_LINES.length).toBeGreaterThan(0))
it('has two models for every job on Chutes, and only confidential ones where a user may have written something', () => {
  for (const [job, models] of Object.entries(CHUTES_JOBS)) {
    expect(new Set(models).size, job).toBeGreaterThanOrEqual(2)
    if (isPrivateJob(job as Job)) for (const model of models) expect(model, job).toMatch(/-TEE$/)
  }
})
