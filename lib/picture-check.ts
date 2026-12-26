import 'server-only'
import { complete, forJob } from '@/lib/llm'
import { lookIn, lookQuestion } from '@/lib/safety/look'

/** Looks at a finished picture before anybody else does. Fails closed: when nobody can look, it is not fit. */
export async function isFit(picture: Uint8Array): Promise<boolean> {
  const { request, code } = await lookQuestion(picture)
  const answer = await complete({ ...request, signal: AbortSignal.timeout(25_000) }, forJob('look')).catch(() => '')
  const seen = lookIn(answer, code)
  if (seen !== 'OK') console.warn('[picture] not shown:', seen)
  return seen === 'OK'
}
