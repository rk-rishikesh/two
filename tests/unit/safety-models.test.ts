import { expect, it } from 'vitest'
import { SUPPORT_LINES } from '@/lib/safety/messages'
import { JOBS } from '@/lib/llm/jobs'

it('never lets an uncensored model rule on safety or on pictures', () => {
  for (const model of [...JOBS.safety, ...JOBS.look]) expect(model).not.toMatch(/uncensored|abliterated|unrestricted/i)
})
it('always has somewhere to send people who need help', () => expect(SUPPORT_LINES.length).toBeGreaterThan(0))
