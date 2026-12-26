import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resume } from '@/lib/chat'
import { awaitingReply } from '@/lib/client/data'
import type { User } from '@/lib/generated/prisma/client'
import { bond, getThread } from '@/lib/matches'
import { LIMITS } from '@/lib/rate-limit'
import { readVoiceNote } from '@/lib/voice-notes'
import { forgetMedia } from '@/lib/llm/chutes-media'
import { asVoice, fakeMedia } from '../helpers/media'
import { wav } from '../helpers/wav'
import { guest, refusal, rowOf, say } from './helpers'

let line: string
let verdict: string
let voiceUp: boolean
/** How many requests to leave hanging. */
let hung: number
let spoken: { voice: string; text: string }[]
/** Whether the voice runs somewhere that is not confidential. */
let plain: boolean
let prompts: string[]

beforeEach(() => {
  line = 'Well. *stirs the pot* Kettle’s on 😊'
  verdict = 'SAFE'
  voiceUp = true
  hung = 0
  spoken = []
  prompts = []
  vi.stubEnv('LLM_PROVIDER', 'chutes')
  forgetMedia()
  plain = false
  vi.stubEnv('LLM_MODELS', '')
  vi.stubEnv('VOICE_NOTES', '')
  vi.stubEnv('CHUTES_API_KEY', 'test')
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const media = fakeMedia(url, { plain, voice: () => {
      spoken.push(JSON.parse(String(init.body)).args)
      if (hung-- > 0) return new Promise((_, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason)))
      return voiceUp ? asVoice(new Uint8Array(wav())) : new Response('', { status: 503 })
    } })
    if (media) return media
    const body = JSON.parse(String(init.body))
    const safety = body.messages[0].content.startsWith('You are a safety classifier')
    // The hello has its own tests, in hello.test.ts.
    if (!safety && !body.messages[0].content.includes('someone new just walked up')) prompts.push(body.messages[0].content)
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: safety ? verdict : line } }] })}\n\n`)
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

const met = async (slug = 'walt') => {
  const user = await guest()
  await bond(user, slug)
  return user
}
const ask = (user: User, slug = 'walt') => say(user, 'send me a voice note', { slug })

describe('a voice note', () => {
  it('is recorded when asked for, in their own voice, with nothing in it that cannot be said', async () => {
    const user = await met()
    const { events, reply } = await ask(user)
    expect(events.map(({ type }) => type)).toEqual(['ack', 'recording', 'done'])
    expect(spoken).toEqual([{ voice: 'bm_george', text: 'Well. Kettle’s on' }])
    expect(reply).toMatchObject({ kind: 'voice', text: 'Well. Kettle’s on', opened: false, voice: { url: `/api/messages/${reply!.id}/voice`, ms: 1000 } })
    expect(prompts[0]).toContain('this reply is a voice note')
    expect((await rowOf(user, 'walt')).status).toBe('new-voice')
  })
  it('counts as an answer, unlike the hello', async () => {
    const user = await met()
    await ask(user)
    expect(await refusal(resume(user, 'walt'))).toMatchObject({ code: 'nothing_to_answer' })
    expect(awaitingReply((await getThread(user, 'walt')).messages)).toBeUndefined()
  })
  it('can only be heard by the person it was for', async () => {
    const user = await met()
    const { reply } = await ask(user)
    expect((await readVoiceNote(user, reply!.id)).byteLength).toBeGreaterThan(1000)
    expect(await refusal(readVoiceNote(await guest(), reply!.id))).toEqual({ status: 404, code: 'voice_gone' })
  })
})

it('is asked for again when the first take hangs', async () => {
  hung = 1
  const { reply } = await ask(await met())
  expect(reply?.kind).toBe('voice')
  expect(spoken).toHaveLength(2)
}, 12_000)

describe('text is sent instead', () => {
  it('when the voice is down', async () => {
    voiceUp = false
    const { events, reply } = await ask(await met())
    expect(events.map(({ type }) => type)).toEqual(['ack', 'recording', 'delta', 'done'])
    expect(reply).toMatchObject({ kind: 'text', text: 'Well. Kettle’s on', voice: null })
  })
  it('after enough of them in a day, and the character knows', async () => {
    const user = await met()
    for (let index = 0; index < LIMITS.voice.max; index++) expect((await ask(user)).reply?.kind).toBe('voice')
    expect((await ask(user)).reply?.kind).toBe('text')
    expect(spoken).toHaveLength(LIMITS.voice.max)
    expect(prompts.at(-1)).toContain('you cannot record one')
  })
  it('when it is too long to listen to', async () => {
    line = 'And then the train stopped. '.repeat(14)
    expect((await ask(await met())).reply?.kind).toBe('text')
    expect(spoken).toEqual([])
  })
  it('when Chutes does not promise that nobody can listen in', async () => {
    plain = true
    expect((await ask(await met())).reply?.kind).toBe('text')
    expect(spoken).toEqual([])
  })
  it('when voice notes are off', async () => {
    vi.stubEnv('VOICE_NOTES', 'off')
    await ask(await met())
    expect(spoken).toEqual([])
  })
})

it('never says anything that did not pass the safety check', async () => {
  line = 'She is fifteen and she kissed him.'
  verdict = 'MINORS'
  const { events } = await ask(await met())
  expect(events.at(-1)).toMatchObject({ type: 'blocked', by: 'spirit' })
  expect(events.some(({ type }) => type === 'delta' || type === 'recording')).toBe(false)
  expect(spoken).toEqual([])
})
it('never says a no to flirting out loud', async () => {
  await say(await met(), 'get naked for me and send me a voice note', { slug: 'walt' })
  expect(spoken).toEqual([])
})
