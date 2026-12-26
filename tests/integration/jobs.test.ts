import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/lib/db'
import type { User } from '@/lib/generated/prisma/client'
import { CHUTES_JOBS } from '@/lib/llm/chutes'
import { bond } from '@/lib/matches'
import { fakeMedia } from '../helpers/media'
import { guest, say } from './helpers'

let asked: { model: string; safety: boolean }[]
let down: string[]

/** A whole gateway: the catalogue, and a model behind it. */
beforeEach(() => {
  asked = []
  down = []
  vi.stubEnv('LLM_PROVIDER', 'chutes')
  vi.stubEnv('VOICE_NOTES', 'off')
  ;(globalThis as { llmCooldowns?: Map<string, number> }).llmCooldowns?.clear()
  vi.stubEnv('LLM_MODELS', '')
  vi.stubEnv('SAFETY_MODEL', '')
  vi.stubEnv('CHUTES_API_KEY', 'test')
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const media = fakeMedia(url)
    if (media) return media
    const { model, messages } = JSON.parse(String(init.body)) as { model: string; messages: { content: string }[] }
    const safety = messages[0].content.startsWith('You are a safety classifier')
    asked.push({ model, safety })
    if (down.includes(model)) return new Response('', { status: 503 })
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: safety ? 'SAFE' : 'Kettle is on.' } }] })}\n\n`)
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

/** Old friends, unless told otherwise: first lines get the good model. */
const met = async (slug: string, { isNew = false } = {}) => {
  const user = await guest()
  await bond(user, slug)
  if (!isNew) await db.match.updateMany({ where: { userId: user.id }, data: { createdAt: new Date(Date.now() - 3 * 86_400_000) } })
  return user
}
const modelFor = async (user: User, slug: string, text = 'what are you cooking') => {
  await say(user, text, { slug })
  return asked.filter(({ safety }) => !safety).at(-1)?.model
}

describe('which model answers', () => {
  const [first, second] = CHUTES_JOBS.friendly
  it('is the first choice for small talk, and for the lines that matter', async () => {
    const user = await met('walt', { isNew: true })
    expect(await modelFor(user, 'walt')).toBe(first)
    expect(await modelFor(user, 'walt', 'my dog is in hospital')).toBe(CHUTES_JOBS.friendlyMoment[0])
  })
  it('is the next one when the first is down', async () => {
    down = [first]
    expect(await modelFor(await met('walt'), 'walt', 'i got the job')).toBe(second)
  })
  it('never lets the operator’s chat model judge what is safe', async () => {
    vi.stubEnv('LLM_MODELS', CHUTES_JOBS.friendly[2])
    await say(await met('walt'), 'i was fifteen when i first fell in love')
    const judges = asked.filter(({ safety }) => safety).map(({ model }) => model)
    expect(judges.length).toBeGreaterThan(0)
    expect(new Set(judges)).toEqual(new Set([CHUTES_JOBS.safety[0]]))
  })
  it('is whatever the operator says, when they say', async () => {
    vi.stubEnv('LLM_MODELS', CHUTES_JOBS.friendly[2])
    expect(await modelFor(await met('walt'), 'walt', 'i got the job')).toBe(CHUTES_JOBS.friendly[2])
  })
})
