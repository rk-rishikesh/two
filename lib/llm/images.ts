import { downloadPublic } from '@/lib/public-download'
import { antseedImageRoutes, normalizeGateway } from './antseed'

/** Real image models that were free on the network when this was written. Prices are still checked every time. */
export const FREE_IMAGE_MODELS = ['cogview-3-flash', 'Kwai-Kolors/Kolors'] as const

export type ImageGateway = { url: string; apiKey?: string; models: readonly string[]; maxUsd: number }

/** The one size every seller takes. Callers crop. */
const SQUARE = '1024x1024'
/** The tallest size sellers list. */
export const TALL = '1024x1792'
/** Just under a megapixel, for the sellers who stop there. */
const SMALLER: Record<string, string> = { [TALL]: '768x1344' }
/** These sellers draw one picture at a time and answer 429 to anyone else. */
const BUSY_WAITS_MS = [2500, 5000, 8000]

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => (clearTimeout(timer), reject(signal.reason)), { once: true })
  })

async function draw(url: string, apiKey: string | undefined, model: string, prompt: string, size: string, signal: AbortSignal): Promise<Buffer | 'busy' | 'too big'> {
  const response = await fetch(`${url}/images/generations`, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}) },
    // Nothing optional: sellers answer 400 to fields they do not know.
    body: JSON.stringify({ model, prompt, size }),
  })
  if (response.status === 429) return 'busy'
  if ((response.status === 400 || response.status === 422) && SMALLER[size] && /exceed/i.test(await response.clone().text())) return 'too big'
  if (!response.ok) throw new Error(`answered ${response.status}`)
  const body = (await response.json()) as { data?: { b64_json?: string; url?: string }[]; images?: string[] }
  const inline = body.data?.[0]?.b64_json ?? body.images?.[0]
  if (inline) return Buffer.from(inline.replace(/^data:[^,]+,/, ''), 'base64')
  if (body.data?.[0]?.url) return downloadPublic(body.data[0].url)
  throw new Error('answered without an image')
}

/** The first seller within the price cap that delivers. Throws when none does. */
export async function generateImage(gateway: ImageGateway, prompt: string, signal: AbortSignal, size: string = SQUARE): Promise<Buffer> {
  const url = normalizeGateway(gateway.url)
  const routes = await antseedImageRoutes({ url, apiKey: gateway.apiKey, wanted: gateway.models, maxUsd: gateway.maxUsd })
  if (!routes.length) throw new Error(`No image seller at or under $${gateway.maxUsd} right now`)
  const failures: string[] = []
  for (const route of routes) {
    const name = route.slice(route.indexOf('@') + 1)
    let fits = size
    try {
      for (const wait of [...BUSY_WAITS_MS, null]) {
        let result = await draw(url, gateway.apiKey, route, prompt, fits, signal)
        if (result === 'too big') result = await draw(url, gateway.apiKey, route, prompt, (fits = SMALLER[size]), signal)
        if (result === 'too big') throw new Error('takes no picture this tall')
        if (result !== 'busy') return result
        if (wait === null) throw new Error('stayed busy')
        await pause(wait, signal)
      }
    } catch (error) {
      if (signal.aborted) throw error
      failures.push(`${name} ${error instanceof Error ? error.message : error}`)
    }
  }
  throw new Error(failures.join('; '))
}
