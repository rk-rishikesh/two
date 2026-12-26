import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/lib/db'
import { introduce, introductionsFor, wouldIntroduce } from '@/lib/friends'
import { LEVELS, levelOf } from '@/lib/friendship'
import type { User } from '@/lib/generated/prisma/client'
import { setLore } from '@/lib/lore'
import { bond, getThread } from '@/lib/matches'
import { guest, rowOf, say } from './helpers'

let asked: string[]
let answer: string

beforeEach(async () => {
  asked = []
  answer = 'the kettle is on'
  vi.stubEnv('LLM_PROVIDER', 'antseed')
  vi.stubEnv('LLM_MODELS', '')
  vi.stubEnv('VOICE_NOTES', 'off')
  vi.stubEnv('ANTSEED_API_KEY', 'test')
  vi.stubEnv('ANTSEED_GATEWAY', `http://localhost/${crypto.randomUUID()}/v1`)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.includes('/models')) return Response.json({ data: ['deepseek-v4-1-flash-1214', 'claude-sonnet-5-6'].map((id) => ({ id, peers: [] })) })
    const system = JSON.parse(String(init.body)).messages[0].content as string
    const safety = system.startsWith('You are a safety classifier')
    if (!safety) asked.push(system)
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: safety ? 'SAFE' : answer } }] })}\n\n`)
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

const spiritOf = (slug: string) => db.spirit.findFirstOrThrow({ where: { slug } })
const matchOf = async (user: User, slug: string) => db.match.findFirstOrThrow({ where: { userId: user.id, spirit: { slug } }, include: { spirit: true } })
const closenessOf = async (user: User, slug: string) => (await matchOf(user, slug)).closeness
const setCloseness = async (user: User, slug: string, closeness: number) => db.match.update({ where: { id: (await matchOf(user, slug)).id }, data: { closeness } })

describe('getting closer', () => {
  it('comes from days and real moments, not from how much is said', async () => {
    const user = await guest()
    await bond(user, 'walt')
    expect(await closenessOf(user, 'walt')).toBe(0)
    await say(user, 'hello', { slug: 'walt' })
    expect(await closenessOf(user, 'walt')).toBe(2)
    for (const text of ['more', 'and more', 'and more again']) await say(user, text, { slug: 'walt' })
    expect(await closenessOf(user, 'walt')).toBe(2)
    const { events } = await say(user, 'my dog died and i feel so alone', { slug: 'walt' })
    expect(events[0]).toMatchObject({ type: 'ack', level: 1, closer: true })
    expect(await rowOf(user, 'walt')).toMatchObject({ level: 1 })
    // Another day counts again.
    await db.match.updateMany({ where: { userId: user.id }, data: { closeDay: '2020-01-01' } })
    await say(user, 'morning', { slug: 'walt' })
    expect(await closenessOf(user, 'walt')).toBe(6)
  })

  it('counts a message once when two arrive together', async () => {
    const user = await guest()
    await bond(user, 'walt')
    await Promise.all(['one', 'two', 'three'].map((text) => say(user, text, { slug: 'walt' })))
    expect(await closenessOf(user, 'walt')).toBe(2)
  })

  it('counts saving something to remember, once a day', async () => {
    const user = await guest()
    await bond(user, 'walt')
    const { mine } = await say(user, 'i take my tea black', { slug: 'walt' })
    for (const saved of [true, false, true]) await setLore(user, mine!.id, saved)
    expect(await closenessOf(user, 'walt')).toBe(3)
  })

  it('changes how they talk', async () => {
    const user = await guest()
    await bond(user, 'walt')
    await say(user, 'hello', { slug: 'walt' })
    expect(asked.at(-1)).toContain('You have only just met')
    await setCloseness(user, 'walt', LEVELS[3].from)
    await say(user, 'hello again', { slug: 'walt' })
    expect(asked.at(-1)).toContain('one of your closest friends')
    expect(levelOf(23)).toBe(2)
  })
})

/** The town tests keep changing the real ones. */
const tie = (a: string, b: string, warmth: number) => vi.spyOn(db.townTie, 'findMany').mockResolvedValue([{ a, b, warmth, note: `${a} and ${b}.`, updatedAt: new Date() }])

describe('introductions', () => {
  const ready = async (slug = 'bee') => {
    const user = await guest()
    await bond(user, slug)
    for (const text of ['hi', 'nice shop', 'what is that one called']) await say(user, text, { slug })
    await setCloseness(user, slug, LEVELS[1].from)
    return user
  }

  it('are made in the middle of a chat, and kept once they were really said', async () => {
    const user = await ready()
    tie('bee', 'walt', 10)
    await say(user, 'i like old radios', { slug: 'bee' })
    expect(asked.at(-1)).toContain('they would get on with Walt, and why')
    // Told to, and did not: it can come up another time.
    expect(await introductionsFor(user)).toEqual([])
    answer = 'You should meet Walt. Say I sent you.'
    const { events } = await say(user, 'like really old ones', { slug: 'bee' })
    const slug = 'walt'
    expect(events.at(-1)).toMatchObject({ type: 'done', introduction: slug })
    expect((await getThread(user, 'bee')).introduction).toBe(slug)

    // One a day is plenty.
    await say(user, 'anyone else', { slug: 'bee' })
    expect(asked.at(-1)).not.toContain('would get on with')

    // And the other one knows who sent them.
    await bond(user, slug)
    expect(await closenessOf(user, slug)).toBe(2)
    expect(await introductionsFor(user)).toEqual([])
    asked = []
    await say(user, 'hello', { slug })
    expect(asked.at(-1)).toContain('because Bee sent them to you')
  })

  it('wait while the two of them are together, or close', async () => {
    const user = await ready()
    tie('bee', 'walt', 10)
    for (const text of ['quiet and a little romantic', 'my feet up on your sofa']) {
      await say(user, text, { slug: 'bee' })
      expect(asked.at(-1)).not.toContain('would get on with')
    }
  })

  it('wait when someone has bad news', async () => {
    const user = await ready()
    await say(user, 'my mum passed away', { slug: 'bee' })
    expect(asked.at(-1)).not.toContain('would get on with')
  })

  it('skip anyone they have fallen out with', async () => {
    const user = await ready('bee')
    const match = await matchOf(user, 'bee')
    const seen = new Set<string>()
    tie('bee', 'jonah', -3)
    for (let step = 0; step < 40; step++) seen.add((await wouldIntroduce(user, match))!.slug)
    expect(seen.has('jonah')).toBe(false)
    expect(seen.has('bee')).toBe(false)
  })

  it('happen once, however many chats are open', async () => {
    const user = await ready()
    const [bee, walt] = await Promise.all(['bee', 'walt'].map(spiritOf))
    expect((await Promise.all([introduce(user, bee.id, walt.id), introduce(user, bee.id, walt.id)])).sort()).toEqual([false, true])
  })
})
