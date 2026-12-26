/**
 * What a call is for. `friendlyMoment` is one of the few messages people remember, `town` plans what
 * people post, `people` writes a whole person, `look` checks finished pictures, `life` is the
 * residents' own days and `mystery` is the week's case.
 */
export type Job = 'friendly' | 'friendlyMoment' | 'town' | 'people' | 'safety' | 'look' | 'life' | 'mystery'

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string }

/** Something to look at, for the models that can. */
export type LookMessage = { role: 'user'; content: ({ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } })[] }

export type ChatRequest = {
  messages: (ChatMessage | LookMessage)[]
  maxTokens: number
  temperature: number
  signal?: AbortSignal
}

/** One concrete thing to call: a model on a base URL. */
export type Target = {
  provider?: string
  baseUrl: string
  apiKey?: string
  model: string
  /** USD per million tokens, where it is known. Known prices count towards the daily limits. */
  price?: { input: number; output: number }
}

export type Usage = { input: number; output: number }

export type LlmErrorCode =
  | 'not_configured'
  | 'auth'
  | 'budget'
  | 'model_unavailable'
  | 'rate_limited'
  | 'bad_request'
  | 'unavailable'
  | 'timeout'
  | 'empty'

export class LlmError extends Error {
  constructor(
    readonly code: LlmErrorCode,
    message: string,
    /** True when trying another model cannot help. */
    readonly fatal = false,
    readonly retryAfterMs?: number,
  ) {
    super(message)
    this.name = 'LlmError'
  }
}

export type AiMode = 'live' | 'demo' | 'off'
