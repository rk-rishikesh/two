import { vi } from 'vitest'
import { CHUTES_JOBS, forgetChutes } from '@/lib/llm/chutes'

export type Asked = { model: string; messages: { role: string; content: string }[]; [key: string]: unknown }

/** Everything the app asks for, at these prices, on a subnet that never leaves this file. */
export function fakeChutes(answer: (body: Asked) => string | number, usage: { prompt_tokens: number; completion_tokens: number } | null = { prompt_tokens: 1000, completion_tokens: 500 }) {
  const asked: Asked[] = []
  const world = { asked, gone: [] as string[], plain: [] as string[], listDown: false, headers: [] as Record<string, string>[] }
  forgetChutes()
  ;(globalThis as { llmCooldowns?: Map<string, number> }).llmCooldowns?.clear()
  vi.stubEnv('LLM_PROVIDER', 'chutes')
  vi.stubEnv('LLM_MODELS', '')
  vi.stubEnv('SAFETY_MODEL', '')
  vi.stubEnv('CHUTES_API_KEY', 'test-key')
  vi.stubEnv('CHUTES_DAILY_USD', '')
  vi.stubEnv('TOWN_DAILY_USD', '')
  vi.stubEnv('VOICE_NOTES', 'off')
  vi.stubEnv('NEW_PICTURES', 'off')
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (!url.startsWith('https://llm.chutes.ai/v1/')) throw new Error(`Went somewhere else: ${url}`)
    if (url.endsWith('/models')) {
      if (world.listDown) return new Response('', { status: 503 })
      const ids = [...new Set(Object.values(CHUTES_JOBS).flat())].filter((id) => !world.gone.includes(id))
      return Response.json({ data: ids.map((id) => ({ id, pricing: { prompt: 1, completion: 2 }, confidential_compute: id.endsWith('-TEE') && !world.plain.includes(id) })) })
    }
    const body = JSON.parse(String(init.body)) as Asked
    asked.push(body)
    world.headers.push(init.headers as Record<string, string>)
    const said = answer(body)
    if (typeof said === 'number') return new Response('{}', { status: said })
    const events = [{ choices: [{ delta: { reasoning_content: 'hm' } }] }, { choices: [{ delta: { content: said } }] }, ...(usage ? [{ choices: [], usage }] : [])]
    return new Response(`${events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('')}data: [DONE]\n\n`)
  })
  return world
}
