import { beforeEach, expect, it, vi } from 'vitest'

let shot = ''
vi.mock('@/lib/llm', async (original) => ({ ...(await original<object>()), complete: async () => JSON.stringify({ shot, caption: 'just this' }) }))
import { imagine } from '@/lib/imagine'

const run = (text: string) => {
  shot = `{look}, ${text}`
  return imagine({ name: 'Wren', systemPrompt: 'You are Wren.' }, { time: { day: '2026-12-26', part: 'evening', hour: 19, weekday: 6 }, doing: { place: 'clock', doing: 'waiting' }, kind: 'right-now' })
}
beforeEach(() => void (shot = ''))

it.each(['laughing, holding a mug by a stack of parcels', 'smirking barefoot on the stairs'])('keeps: %s', async (text) => expect(await run(text)).not.toBeNull())
it.each(['naked by a window', 'nude on a chair', 'topless on a sofa', 'in lingerie by a lamp', 'undressing by a mirror'])('drops: %s', async (text) => expect(await run(text)).toBeNull())
