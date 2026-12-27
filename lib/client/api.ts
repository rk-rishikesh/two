'use client'

import { confirmAdult } from '@/lib/client/age'
import { adultStore, byokStore, enteredStore } from '@/lib/client/stores'
import type { Taste } from '@/lib/taste'
import type { ChatEvent, MeDto } from '@/lib/types'

export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'ApiFailure'
  }
}

const OFFLINE = 'You seem to be offline.'

async function send(path: string, method: string, body: unknown, options: { signal?: AbortSignal; keepalive?: boolean }) {
  try {
    return await fetch(path, {
      method,
      signal: options.signal,
      keepalive: options.keepalive,
      ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiFailure(0, 'offline', OFFLINE)
  }
}

async function toFailure(response: Response): Promise<ApiFailure> {
  const body = (await response.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null
  return new ApiFailure(response.status, body?.error?.code ?? 'server_error', body?.error?.message ?? 'Something broke. Try again.')
}

let starting: Promise<MeDto> | null = null

/** Creates the guest, or returns the one this browser already has. Calls share one request. */
export function startSession(): Promise<MeDto> {
  starting ??= (async () => {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const response = await send('/api/session', 'POST', { ageConfirmed: adultStore.get() === 'yes', timezone }, {})
    if (!response.ok) throw await toFailure(response)
    return (await response.json()) as MeDto
  })().finally(() => {
    starting = null
  })
  return starting
}

let savingTaste: Promise<unknown> | null = null

/** One at a time and in order, so the last tap wins. Everything else waits, because taste decides who can be met. */
export function saveTaste(taste: Taste): Promise<MeDto> {
  const before = savingTaste
  const saving = (async () => {
    await before?.catch(() => {})
    return (await (await request('/api/taste', 'POST', taste, {})).json()) as MeDto
  })()
  savingTaste = saving
  void saving.catch(() => {}).finally(() => {
    if (savingTaste === saving) savingTaste = null
  })
  return saving
}

/** What only adults may do. lib/session.ts decides. This is for asking before the server has to refuse. */
const ADULTS_ONLY = /^\/api\/(?:chat|matches|cards|snap\/generate|table(?:\/(?!going)[^/]+)?|murmur\/(?!follow)[^/]+|people(?:\/[^/]+)?)$/

/** Retries once behind a fresh session, so the first swipe never has to wait for sign-up. */
async function request(path: string, method: string, body: unknown, options: { signal?: AbortSignal; keepalive?: boolean }) {
  if (method === 'POST' && ADULTS_ONLY.test(path) && !(await confirmAdult(startSession))) throw new ApiFailure(403, 'age_required', 'Chats are for people who are 18 or over.')
  // Right after they step into town the guest is still being created. Asking sooner would only get a 401.
  if (starting) await starting.catch(() => {})
  if (savingTaste && path !== '/api/taste') await savingTaste.catch(() => {})
  const response = await send(path, method, body, options)
  if (response.ok) return response
  const failure = await toFailure(response)
  // The second one: this browser remembers their answer and the server does not.
  if (failure.code !== 'age_required' && (failure.code !== 'no_session' || enteredStore.get() === '')) throw failure
  await startSession()
  const retried = await send(path, method, body, options)
  if (!retried.ok) throw await toFailure(retried)
  return retried
}

export async function get<T>(path: string): Promise<T> {
  return (await request(path, 'GET', undefined, {})).json() as Promise<T>
}

export async function remove<T>(path: string): Promise<T> {
  return (await request(path, 'DELETE', undefined, {})).json() as Promise<T>
}

export async function post<T>(path: string, body?: unknown, options: { keepalive?: boolean } = {}): Promise<T> {
  return (await request(path, 'POST', body, options)).json() as Promise<T>
}

export type ChatInput = { slug: string; text: string; kind?: 'text' | 'snap' } | { slug: string; retry: true } | { slug: string; more: true }

/** Sends one message and reports each event as it arrives. Resolves when the stream ends. */
export async function streamChat(input: ChatInput, onEvent: (event: ChatEvent) => void, signal: AbortSignal): Promise<void> {
  const byok = byokStore.get()
  const response = await request('/api/chat', 'POST', { ...input, ...(byok ? { byok } : {}) }, { signal })
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let pending = ''
  let settled = false
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      pending += value
      for (let end = pending.indexOf('\n\n'); end >= 0; end = pending.indexOf('\n\n')) {
        const line = pending.slice(0, end)
        pending = pending.slice(end + 2)
        if (!line.startsWith('data: ')) continue
        const event = JSON.parse(line.slice(6)) as ChatEvent
        settled ||= event.type === 'done' || event.type === 'blocked' || event.type === 'error'
        onEvent(event)
      }
    }
  } catch (error) {
    if (signal.aborted) throw error
    throw new ApiFailure(0, 'offline', 'The connection dropped.')
  }
  if (!settled) throw new ApiFailure(0, 'offline', 'The connection dropped.')
}
