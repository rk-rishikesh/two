import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/lib/db'
import type { User } from '@/lib/generated/prisma/client'
import { modelKey } from '@/lib/llm/models'
import { bond } from '@/lib/matches'
import { LIMITS } from '@/lib/rate-limit'
import { guest, say } from './helpers'

const NAMES = ['deepseek-v4-1-flash-1214', 'deepseek-v4-1-flash-1214-uncensored', 'deepseek-v4-1-flash-uncensored', 'claude-sonnet-5-6', 'glm-5-3-uncensored']
let asked: { model: string; safety: boolean }[]
let down: string[]

/** A whole gateway: the catalogue, and a model behind it. */
beforeEach(() => {
  asked = []
  down = []
  vi.stubEnv('LLM_PROVIDER', '')
  vi.stubEnv('LLM_MODELS', '')
  vi.stubEnv('LLM_MAX_OUTPUT_USD_PER_M', '')
  vi.stubEnv('SAFETY_MODEL', '')
  // A different address each time, so nothing is remembered between tests.
  vi.stubEnv('ANTSEED_GATEWAY', `http://localhost/${crypto.randomUUID()}/v1`)
  vi.stubEnv('ANTSEED_API_KEY', 'test')
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.includes('/models')) return Response.json({ data: NAMES.map((id) => ({ id, peers: [] })) })
    const { model: called, messages } = JSON.parse(String(init.body)) as { model: string; messages: { content: string }[] }
    // Until the catalogue is in, models are asked for by display name.
    const model = NAMES.find((id) => modelKey(id) === modelKey(called)) ?? called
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
  it('is a cheap one for small talk', async () => {
    expect(await modelFor(await met('walt'), 'walt')).toBe('deepseek-v4-1-flash-1214')
  })
  it('is a good one for the first lines', async () => {
    const user = await met('walt', { isNew: true })
    for (let line = 0; line < 3; line++) expect(await modelFor(user, 'walt')).toBe('claude-sonnet-5-6')
    expect(await modelFor(user, 'walt')).toBe('deepseek-v4-1-flash-1214')
  })
  it('is a good one when it matters', async () => {
    expect(await modelFor(await met('walt'), 'walt', 'my dog is in hospital')).toBe('claude-sonnet-5-6')
  })
  it('falls back to the cheap one when the good one is down', async () => {
    down = ['claude-sonnet-5-6', 'Claude Haiku 5.5']
    expect(await modelFor(await met('walt'), 'walt', 'i got the job')).toBe('deepseek-v4-1-flash-1214')
  })
  it('goes back to the cheap one after enough good ones in a day', async () => {
    const user = await met('walt')
    for (let line = 0; line < LIMITS.moment.max; line++) expect(await modelFor(user, 'walt', 'i got the job')).toBe('claude-sonnet-5-6')
    expect(await modelFor(user, 'walt', 'i got the job')).toBe('deepseek-v4-1-flash-1214')
  })
  it('never lets an uncensored model judge what is safe', async () => {
    await say(await met('walt'), 'i was fifteen when i first fell in love')
    const judges = asked.filter(({ safety }) => safety).map(({ model }) => model)
    expect(judges.length).toBeGreaterThan(0)
    expect(new Set(judges)).toEqual(new Set(['deepseek-v4-1-flash-1214']))
  })
  it('is whatever the operator says, when they say', async () => {
    vi.stubEnv('LLM_MODELS', 'glm-5-3-uncensored')
    expect(await modelFor(await met('walt'), 'walt', 'i got the job')).toBe('glm-5-3-uncensored')
  })
})
