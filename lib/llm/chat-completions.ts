import { LlmError, type ChatRequest, type Target, type Usage } from './types'

/**
 * Client for the chat-completions wire format that Chutes, OpenRouter, Together, RunPod and vLLM
 * all speak. Plain fetch: no vendor SDK.
 */

const FIRST_TOKEN_MS = 12_000
const IDLE_MS = 15_000

type ErrorBody = { error?: { code?: string; type?: string; message?: string; param?: string; free_tier?: { retryAfterSeconds?: number } } }

async function toError(response: Response): Promise<LlmError> {
  const body = (await response.json().catch(() => ({}))) as ErrorBody
  const code = body.error?.code ?? body.error?.type ?? ''
  const headerSeconds = Number(response.headers.get('retry-after'))
  const seconds = body.error?.free_tier?.retryAfterSeconds ?? (Number.isFinite(headerSeconds) ? headerSeconds : 0)
  const retryAfterMs = seconds > 0 ? seconds * 1000 : undefined
  // Upstream messages can quote request details, so only the code goes into ours.
  const note = `${response.status}${code ? ` ${code}` : ''}`

  if (code === 'model_not_found' || code === 'model_not_allowed' || response.status === 404) {
    return new LlmError('model_unavailable', `Model not offered (${note})`)
  }
  switch (response.status) {
    case 401:
    case 403:
      return new LlmError('auth', `API key refused (${note})`, true)
    case 402:
      // A spent key stops everything. Anything else may only be one model.
      return new LlmError('budget', `Out of budget (${note})`, code === 'spend_limit_reached', retryAfterMs)
    case 400:
    case 422:
      return new LlmError('bad_request', `Request refused (${note})`)
    case 429:
      return new LlmError('rate_limited', `Rate limited (${note})`, false, retryAfterMs)
    default:
      return new LlmError('unavailable', `Upstream error (${note})`, false, retryAfterMs)
  }
}

/** Drops <think>…</think> even when a tag is split across chunks. */
export function createThinkFilter() {
  let buffer = ''
  let inside = false
  const heldBack = (text: string, tag: string) => {
    for (let n = Math.min(tag.length - 1, text.length); n > 0; n--) {
      if (tag.startsWith(text.slice(-n))) return n
    }
    return 0
  }
  return {
    push(chunk: string): string {
      buffer += chunk
      let out = ''
      for (;;) {
        const tag = inside ? '</think>' : '<think>'
        const at = buffer.indexOf(tag)
        if (at < 0) {
          const keep = heldBack(buffer, tag)
          if (!inside) out += buffer.slice(0, buffer.length - keep)
          buffer = buffer.slice(buffer.length - keep)
          return out
        }
        if (!inside) out += buffer.slice(0, at)
        buffer = buffer.slice(at + tag.length)
        inside = !inside
      }
    },
    flush(): string {
      const rest = inside ? '' : buffer
      buffer = ''
      return rest
    },
  }
}

async function post(target: Target, request: ChatRequest, signal: AbortSignal, thinking: 'off' | 'low' | 'default') {
  return fetch(`${target.baseUrl}/chat/completions`, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(target.apiKey ? { Authorization: `Bearer ${target.apiKey}` } : {}),
    },
    body: JSON.stringify({
      model: target.model,
      messages: request.messages,
      stream: true,
      max_tokens: request.maxTokens,
      temperature: request.temperature,
      // Several of these models reason before they answer. That is seconds of silence in a chat,
      // and a small max_tokens can be spent entirely on it.
      ...(thinking === 'low' ? { reasoning_effort: 'low' } : {}),
      ...(thinking === 'off' ? (target.provider === 'chutes' ? { chat_template_kwargs: { thinking: false, enable_thinking: false } } : { reasoning_effort: 'none' }) : {}),
      // What it really cost comes in the last event.
      ...(target.provider === 'chutes' ? { stream_options: { include_usage: true } } : {}),
    }),
  })
}

/** Yields visible text only. Throws LlmError when nothing visible arrives. */
export async function* streamCompletion(target: Target, request: ChatRequest, onUsage?: (usage: Usage) => void): AsyncGenerator<string> {
  const controller = new AbortController()
  let timedOut = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const arm = (ms: number) => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, ms)
  }
  const onAbort = () => controller.abort()
  if (request.signal?.aborted) controller.abort()
  request.signal?.addEventListener('abort', onAbort, { once: true })

  let sawText = false
  try {
    arm(FIRST_TOKEN_MS)
    let response = await post(target, request, controller.signal, 'off')
    // Some always think, whatever they are told. Then as little as they allow, or the whole answer goes to it.
    for (const thinking of target.provider === 'chutes' ? (['low', 'default'] as const) : (['default'] as const)) {
      if (response.status !== 400 && response.status !== 422) break
      await response.body?.cancel()
      response = await post(target, request, controller.signal, thinking)
    }
    if (!response.ok) throw await toError(response)
    if (!response.body) throw new LlmError('empty', 'Empty response body')

    const filter = createThinkFilter()
    const decoder = new TextDecoder()
    let pending = ''
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      pending += decoder.decode(chunk, { stream: true })
      for (let at = pending.indexOf('\n'); at >= 0; at = pending.indexOf('\n')) {
        const line = pending.slice(0, at).trim()
        pending = pending.slice(at + 1)
        // Blank lines, comments and keep-alives do not count as progress.
        if (!line.startsWith('data:')) continue
        const data = line.slice(5).trim()
        if (!data || data === '[DONE]') continue

        let event: { choices?: { delta?: { content?: string | null } }[]; error?: { code?: string }; usage?: { prompt_tokens?: number; completion_tokens?: number } | null }
        try {
          event = JSON.parse(data)
        } catch {
          continue
        }
        if (event.error) throw new LlmError('unavailable', `Stream failed (${event.error.code ?? 'unknown'})`)

        // Some send a running total with every event, so the latest one counts.
        if (event.usage) onUsage?.({ input: event.usage.prompt_tokens ?? 0, output: event.usage.completion_tokens ?? 0 })

        // reasoning_content is ignored on purpose, and does not reset the first-token clock.
        const content = event.choices?.[0]?.delta?.content
        const text = content ? filter.push(content) : ''
        if (!text) continue
        if (sawText || text.trim()) {
          sawText = true
          arm(IDLE_MS)
          yield text
        }
      }
    }
    const rest = filter.flush()
    if (rest.trim()) {
      sawText = true
      yield rest
    }
    if (!sawText) throw new LlmError('empty', 'The model returned no text')
  } catch (error) {
    if (error instanceof LlmError) throw error
    if (request.signal?.aborted) throw error
    if (timedOut) throw new LlmError('timeout', sawText ? 'The model stopped mid-reply' : 'The model took too long to start')
    throw new LlmError('unavailable', `Could not reach the model (${error instanceof Error ? error.name : 'unknown'})`)
  } finally {
    clearTimeout(timer)
    request.signal?.removeEventListener('abort', onAbort)
    controller.abort()
  }
}
