import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/lib/db'
import { aiMode, complete, forJob, thinkingAbout } from '@/lib/llm'
import { checkChutes, CHUTES_JOBS } from '@/lib/llm/chutes'
import { thinkingToday, thoughtsOnQuestion, thoughtsOnScene } from '@/lib/thinking'
import { forgetMedia, generateImage, PICTURE_CHUTES, speak, TALL, VOICE_CHUTE } from '@/lib/llm/chutes-media'
import { bookMedia, today } from '@/lib/llm/usage'
import { townLives } from '@/lib/life'
import { ask } from '@/lib/life/writer'
import { bond } from '@/lib/matches'
import { fakeChutes } from '../helpers/chutes'
import { asPicture, asVoice, fakeMedia } from '../helpers/media'
import { guest, say } from './helpers'

const request = { messages: [{ role: 'user' as const, content: 'hello there' }], maxTokens: 500, temperature: 0 }
const spent = async (scope: 'all' | 'town') => (await db.llmSpend.findUnique({ where: { day_scope: { day: today(), scope } } }))?.usd ?? 0

vi.unmock('@/lib/llm/usage')

beforeEach(async () => {
  for (const method of ['warn', 'error', 'info'] as const) vi.spyOn(console, method).mockImplementation(() => {})
  await db.llmSpend.deleteMany()
  await db.llmCall.deleteMany()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('Chutes', () => {
  it('answers a chat, with the key, without thinking out loud first', async () => {
    const { asked, headers } = fakeChutes(() => 'Kettle is on.')
    const user = await guest()
    await bond(user, 'walt')
    expect((await say(user, 'what are you cooking', { slug: 'walt' })).reply?.text).toBe('Kettle is on.')
    expect(asked.at(-1)).toMatchObject({ model: CHUTES_JOBS.friendly[0], stream: true, stream_options: { include_usage: true }, chat_template_kwargs: { thinking: false } })
    expect(headers.at(-1)!.Authorization).toBe('Bearer test-key')
  })
  it('is off without a key, and on with nothing but one', () => {
    fakeChutes(() => 'x')
    expect([aiMode(), townLives()]).toEqual(['live', true])
    vi.stubEnv('LLM_PROVIDER', '')
    expect([aiMode(), townLives()]).toEqual(['live', true])
    vi.stubEnv('LLM_PROVIDER', 'chutes')
    vi.stubEnv('CHUTES_API_KEY', '')
    expect(aiMode()).toBe('off')
  })
  it('gives each job its own model', async () => {
    const { asked } = fakeChutes(() => 'ok')
    for (const job of ['life', 'mystery', 'look', 'safety'] as const) await complete(request, forJob(job))
    expect(asked.map(({ model }) => model)).toEqual([CHUTES_JOBS.life[0], CHUTES_JOBS.mystery[0], CHUTES_JOBS.look[0], CHUTES_JOBS.safety[0]])
  })
  it('lets the operator pick who chats, and never who judges', async () => {
    const { asked } = fakeChutes(() => 'ok')
    vi.stubEnv('LLM_MODELS', CHUTES_JOBS.life[0])
    await complete(request, forJob('friendly'))
    await complete(request, forJob('safety'))
    expect(asked.map(({ model }) => model)).toEqual([CHUTES_JOBS.life[0], CHUTES_JOBS.safety[0]])
  })
})

describe('when a model is not there', () => {
  it('carries on with the next one, and says so in the books', async () => {
    fakeChutes(({ model }) => (model === CHUTES_JOBS.life[0] ? 503 : 'Morning.'))
    expect(await thinkingAbout('scene:x', () => ask(request))).toBe('Morning.')
    const calls = await db.llmCall.findMany({ where: { subject: 'scene:x' }, orderBy: { createdAt: 'asc' } })
    expect(calls).toMatchObject([
      { job: 'life', model: CHUTES_JOBS.life[0], attempt: 0, ok: false, error: 'unavailable', usd: 0 },
      { job: 'life', model: CHUTES_JOBS.life[1], attempt: 1, ok: true, error: null, inputTokens: 1000, outputTokens: 500, usd: 0.002, isEstimate: false },
    ])
    expect(JSON.stringify(calls)).not.toMatch(/hello there|Morning/)
  })
  it('does not even ask for one that left the subnet', async () => {
    const world = fakeChutes(() => 'ok')
    world.gone = [CHUTES_JOBS.friendly[0]]
    await complete(request, forJob('friendly'))
    expect(world.asked.map(({ model }) => model)).toEqual([CHUTES_JOBS.friendly[1]])
    await checkChutes()
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining(CHUTES_JOBS.friendly[0]))
  })
  it('never sends a user’s words to hardware that is not confidential', async () => {
    const world = fakeChutes(() => 'ok')
    world.plain = [...CHUTES_JOBS.safety]
    await expect(complete(request, forJob('safety'))).rejects.toMatchObject({ code: 'model_unavailable' })
    vi.stubEnv('LLM_MODELS', CHUTES_JOBS.mystery[0])
    await expect(complete(request, forJob('friendly'))).rejects.toMatchObject({ code: 'model_unavailable' })
    expect(world.asked).toEqual([])
  })
  it('uses the usual names while the list cannot be read', async () => {
    const world = fakeChutes(() => 'ok')
    world.listDown = true
    expect(await complete(request, forJob('friendly'))).toBe('ok')
  })
})

describe('who is thinking', () => {
  it('is open to everybody for the town, and only to the one who asked for a question', async () => {
    fakeChutes(({ model }) => (model === CHUTES_JOBS.life[0] ? 503 : 'Morning.'))
    const scene = crypto.randomUUID()
    await thinkingAbout(`scene:${scene}`, () => ask(request))
    expect(await thoughtsOnScene(scene)).toMatchObject([{ ok: false, stoodIn: false }, { ok: true, stoodIn: true, model: CHUTES_JOBS.life[1], usd: 0.002 }])

    const [one, other] = [await guest(), await guest()]
    const at = new Date('2099-01-07T10:00:00Z')
    await db.townCase.upsert({ where: { week: '2099-01-05' }, create: { week: '2099-01-05' }, update: {} })
    const { id } = await db.caseQuestion.create({ data: { week: '2099-01-05', userId: one.id, who: 'dev', nth: 0, text: 'so?', answer: 'So.', createdAt: at } })
    await thinkingAbout(`question:${id}`, () => complete(request, forJob('friendly')))
    expect(await thoughtsOnQuestion(one, id)).toMatchObject([{ model: CHUTES_JOBS.friendly[0], ok: true }])
    expect(await thoughtsOnQuestion(other, id)).toEqual([])

    const all = await thinkingToday()
    expect(all).toMatchObject({ provider: 'chutes', subnet: 64, hippius: false, budget: { all: { limit: 5 }, town: { spent: expect.closeTo(0.002), limit: 1 } } })
    // Other tests keep the town busy meanwhile, with models of their own.
    const of = (model: string) => all.models.find((row) => row.model === model)
    expect(of(CHUTES_JOBS.life[0])).toMatchObject({ calls: 1, failed: 1, usd: 0, jobs: [{ job: 'life', calls: 1 }] })
    expect(of(CHUTES_JOBS.life[0])!.hours.at(-1)).toBe(1)
    expect(of(CHUTES_JOBS.life[1])).toMatchObject({ calls: 1, failed: 0, tokens: 1500, usd: 0.002 })
    expect(all.today.rescued).toBeGreaterThanOrEqual(1)
    expect(JSON.stringify(all)).not.toContain(id)
  })
})

describe('the daily limits', () => {
  it('stop the town before it costs more, and leave the chats alone', async () => {
    const { asked } = fakeChutes(() => 'ok')
    // One call holds back at most $0.001 or so, and turns out to cost $0.002.
    vi.stubEnv('TOWN_DAILY_USD', '0.0045')
    for (let call = 0; call < 2; call++) await ask(request)
    await expect(ask(request)).rejects.toMatchObject({ code: 'budget', fatal: true })
    expect(asked).toHaveLength(2)
    expect(await spent('town')).toBeCloseTo(0.004)
    expect(await complete(request, forJob('friendly'))).toBe('ok')
    expect(await spent('all')).toBeCloseTo(0.006)
  })
  it('hold when many ask at once', async () => {
    const { asked } = fakeChutes(() => 'ok', null)
    const one = (12 * 1 + 500 * 2) / 1_000_000
    vi.stubEnv('CHUTES_DAILY_USD', String(one * 3.5))
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => complete(request, forJob('friendly'))))
    expect(asked.length).toBeGreaterThanOrEqual(3)
    expect(results.some(({ status }) => status === 'rejected')).toBe(true)
    expect(await spent('all')).toBeLessThanOrEqual(one * 3.5)
  })
  it('read a typo as nothing at all, not as no limit', async () => {
    const { asked } = fakeChutes(() => 'ok')
    vi.stubEnv('CHUTES_DAILY_USD', 'five')
    await expect(complete(request, forJob('friendly'))).rejects.toMatchObject({ code: 'budget' })
    expect(asked).toEqual([])
  })
  it('do not count a call that was turned away', async () => {
    fakeChutes(() => 429)
    await expect(complete(request, forJob('friendly'))).rejects.toMatchObject({ code: 'rate_limited' })
    expect(await spent('all')).toBeCloseTo(0)
  })
})

describe('pictures and voices', () => {
  const picture = () => asPicture(new Uint8Array([1, 2, 3]))
  const options = () => ({ apiKey: 'test-key', signal: AbortSignal.timeout(5_000), book: bookMedia, waitMs: 1 })
  let asked: { url: string; body: { prompt?: string; width?: number; text?: string; voice?: string } }[]
  const chutes = (answer: (url: string, nth: number) => Response, plain = false) => {
    asked = []
    forgetMedia()
    vi.stubEnv('CHUTES_DAILY_USD', '')
    const make = (url: string, init: RequestInit) => () => {
      asked.push({ url, body: JSON.parse(String(init.body)) })
      return answer(url, asked.length)
    }
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => fakeMedia(url, { plain, picture: make(url, init), voice: make(url, init) }))
  }
  const books = () => db.llmCall.findMany({ where: { job: { in: ['draw', 'voice'] } }, orderBy: { createdAt: 'asc' } })

  it('are drawn by the first model, and paid for by the time it took', async () => {
    chutes(picture)
    expect([...(await generateImage('a kettle', { ...options(), size: TALL }))]).toEqual([1, 2, 3])
    expect(asked).toEqual([{ url: PICTURE_CHUTES[0].url, body: { prompt: 'a kettle', width: 1024, height: 1792 } }])
    const [row] = await books()
    expect(row).toMatchObject({ job: 'draw', model: 'Z-Image-Turbo', ok: true, isEstimate: true })
    expect(row.usd).toBeCloseTo((row.tookMs / 1000) * 0.001, 8)
    expect(await spent('all')).toBeCloseTo(row.usd!, 8)
    expect(JSON.stringify(row)).not.toContain('kettle')
  })
  it('are asked for once more when it is busy, and then from the other model', async () => {
    chutes((url) => (url === PICTURE_CHUTES[0].url ? new Response('', { status: 429 }) : picture()))
    await generateImage('a kettle', options())
    expect(asked.map(({ url }) => url)).toEqual([PICTURE_CHUTES[0].url, PICTURE_CHUTES[0].url, PICTURE_CHUTES[1].url])
    expect(await books()).toMatchObject([{ ok: false, usd: 0 }, { ok: false, usd: 0 }, { ok: true, attempt: 1, model: 'FLUX.1-schnell' }])
  })
  it('go to the model that reads long prompts when one is long', async () => {
    chutes(picture)
    const prompt = 'a kettle '.repeat(200)
    await generateImage(prompt, { ...options(), size: TALL })
    // Not wrapped in anything: the live one answers 400 to that.
    expect(asked).toEqual([{ url: PICTURE_CHUTES[1].url, body: { prompt, width: 1024, height: 1792 } }])
  })
  it('are not made past the daily limit', async () => {
    chutes(picture)
    vi.stubEnv('CHUTES_DAILY_USD', '0.001')
    await expect(generateImage('a kettle', options())).rejects.toMatchObject({ code: 'budget' })
    expect(asked).toEqual([])
    expect(await books()).toEqual([])
  })
  it('never send a private line to hardware that is not confidential', async () => {
    chutes(() => asVoice(new Uint8Array([1])), true)
    const say = () => speak('see you at nine', { apiKey: 'test-key', voice: 'bm_george', signal: AbortSignal.timeout(5_000), withinMs: 1_000, book: bookMedia })
    await expect(say()).rejects.toMatchObject({ code: 'model_unavailable' })
    vi.stubGlobal('fetch', async () => new Response('', { status: 503 }))
    forgetMedia()
    await expect(say()).rejects.toMatchObject({ code: 'model_unavailable' })
    expect(asked).toEqual([])
  })
  it('say the line in the voice asked for', async () => {
    chutes(() => asVoice(new Uint8Array([1])))
    await speak('see you at nine', { apiKey: 'test-key', voice: 'bm_george', signal: AbortSignal.timeout(5_000), withinMs: 1_000, book: bookMedia })
    expect(asked).toEqual([{ url: VOICE_CHUTE.url, body: { text: 'see you at nine', voice: 'bm_george' } }])
  })
  it('are not taken from something that is not one', async () => {
    chutes(() => Response.json({ detail: 'soon' }))
    await expect(generateImage('a kettle', options())).rejects.toThrow('answered without a picture')
  })
})
