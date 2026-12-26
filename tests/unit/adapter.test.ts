import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { complete, LlmError, streamChat } from '@/lib/llm'
import { createThinkFilter, streamCompletion } from '@/lib/llm/chat-completions'
import type { ChatRequest } from '@/lib/llm/types'

// The books are kept in the database, and have their own tests in integration/chutes.test.ts.
vi.mock('@/lib/llm/usage', () => ({ startCall: async () => ({ onUsage() {}, onText() {}, end: async () => {} }), thinkingAbout: (_: string, work: () => unknown) => work() }))

type Sent = { url: string; model: string; key: string | null; body: Record<string, unknown> }
type Reply = Response | ((signal: AbortSignal) => Response)

let sent: Sent[]
let answers: (request: Sent) => Reply

const request: ChatRequest = { messages: [{ role: 'user', content: 'hi' }], maxTokens: 50, temperature: 1 }
const target = { baseUrl: 'https://gateway.test/v1', apiKey: 'key', model: 'm' }

const event = (content: string) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`
const sse = (...parts: string[]) => new Response(parts.join(''))
const words = (...text: string[]) => sse(...text.map(event), 'data: [DONE]\n\n')
const failure = (status: number, code: string, headers?: HeadersInit) => Response.json({ error: { code, message: 'secret detail from upstream' } }, { status, headers })

async function read(stream: AsyncIterable<string>) {
  let text = ''
  for await (const piece of stream) text += piece
  return text
}
const errorFrom = (work: Promise<unknown>) => work.then(() => null, (error: LlmError) => error)

beforeEach(() => {
  sent = []
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body))
    const call = { url, model: body.model, key: new Headers(init.headers).get('authorization'), body }
    sent.push(call)
    const reply = answers(call)
    return typeof reply === 'function' ? reply(init.signal!) : reply
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

describe('one model', () => {
  it('streams text and says nothing about the rest', async () => {
    answers = () => sse(': keep-alive\n\n', 'data: {"choices":[{"delta":{"reasoning_content":"hmm"}}]}\n\n', event('Sit'), 'data: not json\n\n', event(' down.'), 'data: [DONE]\n\n')
    expect(await read(streamCompletion(target, request))).toBe('Sit down.')
    expect(sent[0]).toMatchObject({ url: 'https://gateway.test/v1/chat/completions', key: 'Bearer key', body: { stream: true, max_tokens: 50, reasoning_effort: 'none' } })
  })

  it('reads events that arrive in pieces, even inside a letter', async () => {
    const bytes = new TextEncoder().encode(event('Café ') + event('olé 🔥'))
    answers = () => new Response(new ReadableStream({ start: (c) => (bytes.forEach((byte) => c.enqueue(new Uint8Array([byte]))), c.close()) }))
    expect(await read(streamCompletion(target, request))).toBe('Café olé 🔥')
  })

  it('asks again without the reasoning switch when a seller refuses it', async () => {
    answers = ({ body }) => ('reasoning_effort' in body ? failure(400, 'unknown_field') : words('ok'))
    expect(await read(streamCompletion(target, request))).toBe('ok')
    expect(sent).toHaveLength(2)
  })

  it('lets a model on Chutes that always thinks do as little of it as it can', async () => {
    answers = ({ body }) => ('chat_template_kwargs' in body ? failure(400, 'invalid_parameter_error') : words('ok'))
    expect(await read(streamCompletion({ ...target, provider: 'chutes' }, request))).toBe('ok')
    expect(sent.map(({ body }) => body.reasoning_effort)).toEqual([undefined, 'low'])
    sent = []
    answers = ({ body }) => ('chat_template_kwargs' in body || 'reasoning_effort' in body ? failure(400, 'invalid_parameter_error') : words('ok'))
    expect(await read(streamCompletion({ ...target, provider: 'chutes' }, request))).toBe('ok')
    expect(sent).toHaveLength(3)
  })

  it.each([
    [401, 'invalid_api_key', 'auth', true],
    [402, 'spend_limit_reached', 'budget', true],
    [402, 'insufficient_deposit', 'budget', false],
    [404, 'model_not_found', 'model_unavailable', false],
    [429, 'rate_limited', 'rate_limited', false],
    [503, 'overloaded', 'unavailable', false],
  ])('turns %i %s into %s', async (status, code, expected, fatal) => {
    answers = () => failure(status, code)
    const error = await errorFrom(read(streamCompletion(target, request)))
    expect(error).toMatchObject({ code: expected, fatal })
    expect(error!.message).not.toContain('secret detail')
  })

  it('treats silence as a failure', async () => {
    answers = () => words('', '  ')
    expect(await errorFrom(read(streamCompletion(target, request)))).toMatchObject({ code: 'empty' })
  })

  it('gives up on a model that never starts, keep-alives or not', async () => {
    vi.useFakeTimers()
    answers = () => (signal) =>
      new Response(
        new ReadableStream({
          start(controller) {
            const beat = setInterval(() => controller.enqueue(new TextEncoder().encode(': ping\n\n')), 1000)
            signal.addEventListener('abort', () => (clearInterval(beat), controller.error(signal.reason)))
          },
        }),
      )
    const result = errorFrom(read(streamCompletion(target, request)))
    await vi.advanceTimersByTimeAsync(12_500)
    expect(await result).toMatchObject({ code: 'timeout' })
  })
})

describe('think filter', () => {
  const run = (...chunks: string[]) => {
    const filter = createThinkFilter()
    return chunks.map((chunk) => filter.push(chunk)).join('') + filter.flush()
  }
  it('drops thoughts, wherever the tag is cut', () => {
    const text = 'a<think>secret</think>b'
    for (let i = 1; i < text.length; i++) expect(run(text.slice(0, i), text.slice(i))).toBe('ab')
  })
  it('drops thoughts that never end', () => expect(run('hello <think>secret')).toBe('hello '))
  it('leaves other tags and stray brackets alone', () => expect(run('1 < 2 <b', '>x</b> <th')).toBe('1 < 2 <b>x</b> <th'))
})

describe('several models', () => {
  const use = (...models: string[]) => {
    vi.stubEnv('LLM_PROVIDER', 'openrouter')
    vi.stubEnv('LLM_API_KEY', 'operator-key')
    vi.stubEnv('LLM_MODELS', models.join(','))
  }
  const chat = (options = {}) => read(streamChat(request, { mock: null, ...options }))
  const asked = () => sent.map(({ model }) => model)

  it('moves on when one is busy, and lets it rest', async () => {
    use('busy-1', 'good-1')
    answers = ({ model }) => (model === 'busy-1' ? failure(429, 'rate_limited') : words('hey'))
    expect(await chat()).toBe('hey')
    expect(await chat()).toBe('hey')
    expect(asked()).toEqual(['busy-1', 'good-1', 'good-1'])
  })

  it('stops at once when the key is refused: the next model would refuse it too', async () => {
    use('locked-1', 'locked-2')
    answers = () => failure(401, 'invalid_api_key')
    expect(await errorFrom(chat())).toMatchObject({ code: 'auth' })
    expect(asked()).toEqual(['locked-1'])
  })

  it('never switches voice halfway through a reply', async () => {
    use('breaks-1', 'good-2')
    answers = ({ model }) => (model === 'breaks-1' ? sse(event('I was '), 'data: {"error":{"code":"upstream_gone"}}\n\n') : words('someone else'))
    let heard = ''
    const error = await errorFrom((async () => { for await (const text of streamChat(request, { mock: null })) heard += text })())
    expect([heard, error?.code]).toEqual(['I was ', 'unavailable'])
    expect(asked()).toEqual(['breaks-1'])
  })

  it('still tries when everything is resting', async () => {
    use('tired-1')
    answers = () => failure(503, 'overloaded')
    await errorFrom(chat())
    answers = () => words('back')
    expect(await chat()).toBe('back')
  })

  it('sends a visitor’s own key to their provider only, and never the operator’s', async () => {
    use('operator-model')
    answers = () => words('yours')
    await chat({ byok: { provider: 'together', apiKey: 'visitor-key', model: 'their/model' } })
    expect(sent).toMatchObject([{ url: 'https://api.together.xyz/v1/chat/completions', key: 'Bearer visitor-key', model: 'their/model' }])
  })

  it('admits that the demo cannot review anything', async () => {
    vi.stubEnv('LLM_PROVIDER', 'mock')
    expect(await errorFrom(complete(request, {}))).toMatchObject({ code: 'not_configured' })
    expect(sent).toEqual([])
  })
})
