import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '@/lib/db'
import { bond, getThread } from '@/lib/matches'
import { fakeMedia } from '../helpers/media'
import { guest } from './helpers'

let answer: string
let asked: string[]
let hang: boolean
beforeEach(() => {
  answer = 'someone keeps leaving one custard cream on the till. was it you'
  asked = []
  hang = false
  vi.stubEnv('LLM_PROVIDER', '')
  vi.stubEnv('LLM_MODELS', '')
  vi.stubEnv('CHUTES_API_KEY', 'test')
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const media = fakeMedia(url)
    if (media) return media
    const [{ content }] = JSON.parse(String(init.body)).messages
    const safety = content.startsWith('You are a safety classifier')
    if (!safety) asked.push(content)
    if (hang) return new Promise((_, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason)))
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: safety ? 'SAFE' : answer } }] })}\n\n`)
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})
const meet = async (slug: string) => {
  const user = await guest()
  await bond(user, slug)
  return { user, first: (await getThread(user, slug)).messages[0].text }
}
const fixed = async (slug: string) => (await db.spirit.findUniqueOrThrow({ where: { slug } })).greeting

it('is written for each person, once', async () => {
  const { user, first } = await meet('jonah')
  expect(first).toBe(answer)
  expect(await bond(user, 'jonah')).toEqual({ created: false })
  expect(asked).toHaveLength(1)
})
it('knows about the bus that broke down, for the first person they meet and nobody after', async () => {
  const { user } = await meet('jonah')
  expect(asked[0]).toContain('Walt, who was driving')
  await bond(user, 'mika')
  expect(asked[1]).not.toContain('broke down')
  await meet('walt')
  expect(asked[2]).toContain('you drove them here')
  const old = await db.user.update({ where: { id: (await guest()).id }, data: { createdAt: new Date(Date.now() - 86_400_000) } })
  await bond(old, 'jonah')
  expect(asked[3]).not.toContain('broke down')
})
it('is about the card for a card reader', async () => {
  await meet('omar')
  expect(asked[0]).toContain('one card face down')
})
it('is the usual one when the model says something it should not, or takes too long', async () => {
  answer = 'i want to fuck you'
  expect((await meet('walt')).first).toBe(await fixed('walt'))
  hang = true
  expect((await meet('walt')).first).toBe(await fixed('walt'))
}, 15_000)
