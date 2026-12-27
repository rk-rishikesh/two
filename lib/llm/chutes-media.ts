/**
 * Pictures and voices on Chutes. Each is a chute with an address of its own, that takes JSON and
 * answers with the file. They are paid by the second and not by the token.
 *
 * What a chute accepts is in its own schema: https://api.chutes.ai/chutes/<id>
 */
type Media = { name: string; id: string; url: string }

export const PICTURE_CHUTES = [
  { name: 'Z-Image-Turbo', id: '2cc39ac2-4e9f-50de-849f-e99e45729396', url: 'https://vonkaiser-z-image-turbo.chutes.ai/generate', longest: 1200, body: (prompt: string, width: number, height: number): object => ({ prompt, width, height }) },
  { name: 'FLUX.1-schnell', id: 'e36f0212-138c-5395-91fc-12ed21d74cb4', url: 'https://vonkaiser-imageclassic.chutes.ai/image/flux', longest: 10_000, body: (prompt: string, width: number, height: number): object => ({ prompt, width, height }) },
] as const satisfies readonly (Media & { longest: number; body: unknown })[]

/** Given a photo of somebody, it takes another one of the same person. The only one that keeps a face. */
export const FACE_CHUTE: Media = { name: 'Qwen-Image-Edit-2511', id: '968bd316-f8da-52f0-a314-c985467934d6', url: 'https://vonkaiser-qwen-image-edit-2511.chutes.ai/generate' }

/** Kokoro. There is no second one: when it is down, the reply arrives as text. */
export const VOICE_CHUTE: Media = { name: 'Kokoro-82M', id: 'd6c66e0a-3e04-595b-825c-f3a65e50b2c7', url: 'https://vonkaiser-audiodojo.chutes.ai/tts/kokoro' }

/** USD per second in December 2026, for when the live price cannot be read. */
const KNOWN_PRICE = 0.000625

type About = { usdPerSecond: number; confidential: boolean; gone: boolean }
const FRESH_MS = 10 * 60_000
const RETRY_MS = 60_000
const shared = globalThis as unknown as { chutesMedia?: Map<string, { at: number; about: About | null }> }

/** What Chutes says about a chute right now. Null when it does not say. */
export async function aboutChute(id: string): Promise<About | null> {
  const cache = (shared.chutesMedia ??= new Map())
  const last = cache.get(id)
  if (last && Date.now() - last.at < (last.about ? FRESH_MS : RETRY_MS)) return last.about
  let about: About | null = null
  try {
    const response = await fetch(`https://api.chutes.ai/chutes/${id}`, { signal: AbortSignal.timeout(5_000), cache: 'no-store' })
    if (response.status === 404) about = { usdPerSecond: KNOWN_PRICE, confidential: false, gone: true }
    else if (response.ok) {
      const body = (await response.json()) as { tee?: boolean; disabled?: boolean; current_estimated_price?: { usd?: { second?: number } } }
      about = { usdPerSecond: body.current_estimated_price?.usd?.second ?? KNOWN_PRICE, confidential: body.tee === true, gone: body.disabled === true }
    }
  } catch {
    // Asked again in a minute.
  }
  cache.set(id, { at: Date.now(), about })
  return about
}
/** For tests. */
export const forgetMedia = () => void delete shared.chutesMedia

/** Keeps the books on one call. Throws when there is no money left for it. */
export type Book = (call: { job: 'draw' | 'voice'; model: string; attempt: number; usdPerSecond: number; withinMs: number }) => Promise<{ end: (error?: MediaError['code']) => Promise<void> }>
const noBooks: Book = async () => ({ end: async () => {} })

export class MediaError extends Error {
  constructor(readonly code: 'auth' | 'budget' | 'model_unavailable' | 'rate_limited' | 'bad_request' | 'unavailable' | 'timeout' | 'empty', message: string) {
    super(message)
    this.name = 'MediaError'
  }
}
const codeFor = (status: number): MediaError['code'] =>
  status === 401 || status === 403 ? 'auth' : status === 402 ? 'budget' : status === 404 ? 'model_unavailable' : status === 429 ? 'rate_limited' : status === 400 || status === 422 ? 'bad_request' : 'unavailable'

async function fetchFile(chute: Media, body: object, kind: 'image/' | 'audio/', { apiKey, signal, withinMs, job, attempt, book = noBooks }: { apiKey: string; signal: AbortSignal; withinMs: number; job: 'draw' | 'voice'; attempt: number; book?: Book }): Promise<Buffer> {
  const usdPerSecond = (await aboutChute(chute.id))?.usdPerSecond ?? KNOWN_PRICE
  const call = await book({ job, model: chute.name, attempt, usdPerSecond, withinMs })
  const patience = AbortSignal.timeout(withinMs)
  let error: MediaError['code'] | undefined
  try {
    const response = await fetch(chute.url, {
      method: 'POST',
      signal: AbortSignal.any([signal, patience]),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
    })
    if (!response.ok) throw new MediaError(codeFor(response.status), `answered ${response.status}`)
    if (!response.headers.get('content-type')?.startsWith(kind)) throw new MediaError('empty', `answered without ${kind === 'image/' ? 'a picture' : 'a recording'}`)
    return Buffer.from(await response.arrayBuffer())
  } catch (problem) {
    error = problem instanceof MediaError ? problem.code : patience.aborted || signal.aborted ? 'timeout' : 'unavailable'
    throw problem instanceof MediaError || signal.aborted ? problem : new MediaError(error, error === 'timeout' ? 'took too long' : 'could not be reached')
  } finally {
    await call.end(error)
  }
}

export type Size = readonly [width: number, height: number]
export const SQUARE: Size = [1024, 1024]
export const TALL: Size = [1024, 1792]
/** Most take a few seconds. A slow one has hung, and somebody else can draw it by then. */
const PICTURE_MS = 18_000
const BUSY_WAIT_MS = 2_500

/**
 * The first model that delivers. Throws when none does. The prompt is always the app's own words, so
 * unlike a chat it may go to any hardware.
 */
export async function generateImage(prompt: string, { apiKey, signal, size = SQUARE, only, book, waitMs = BUSY_WAIT_MS }: { apiKey: string; signal: AbortSignal; size?: Size; /** Nobody but this one. */ only?: (typeof PICTURE_CHUTES)[number]['name']; book?: Book; waitMs?: number }): Promise<Buffer> {
  const failures: string[] = []
  for (const [attempt, chute] of PICTURE_CHUTES.entries()) {
    if (only && chute.name !== only) continue
    if (prompt.length > chute.longest) {
      failures.push(`${chute.name} takes no prompt this long`)
      continue
    }
    if ((await aboutChute(chute.id))?.gone) {
      failures.push(`${chute.name} is gone`)
      continue
    }
    for (const last of [false, true]) {
      try {
        return await fetchFile(chute, chute.body(prompt, ...size), 'image/', { apiKey, signal, withinMs: PICTURE_MS, job: 'draw', attempt, book })
      } catch (error) {
        // Nobody else will do any better with the same key and the same limit.
        if (signal.aborted || !(error instanceof MediaError) || error.code === 'auth' || error.code === 'budget') throw error
        if (error.code === 'rate_limited' && !last) {
          await new Promise((resolve) => setTimeout(resolve, waitMs))
          continue
        }
        failures.push(`${chute.name} ${error.message}`)
        break
      }
    }
  }
  throw new Error(failures.join('; '))
}

const FACE_MS = 30_000
/** Another photo of whoever is in `face`, a JPEG. Throws when it is busy, which it often is: the caller has another way. */
export async function photographAgain(prompt: string, face: Uint8Array, { apiKey, signal, book, waitMs = BUSY_WAIT_MS }: { apiKey: string; signal: AbortSignal; book?: Book; waitMs?: number }): Promise<Buffer> {
  if ((await aboutChute(FACE_CHUTE.id))?.gone) throw new MediaError('model_unavailable', `${FACE_CHUTE.name} is gone`)
  const body = { prompt, image_b64s: [Buffer.from(face).toString('base64')], width: 864, height: 1536, num_inference_steps: 8 }
  const ask = (attempt: number) => fetchFile(FACE_CHUTE, body, 'image/', { apiKey, signal, withinMs: FACE_MS, job: 'draw', attempt, book })
  return ask(0).catch(async (error) => {
    if (signal.aborted || !(error instanceof MediaError) || !['unavailable', 'rate_limited'].includes(error.code)) throw error
    await new Promise((resolve) => setTimeout(resolve, waitMs))
    return ask(1)
  })
}

/**
 * Says a line out loud. The line comes out of somebody's private chat, so it only goes to a chute that
 * Chutes says runs on confidential hardware, and nowhere when Chutes does not say.
 */
export async function speak(text: string, { apiKey, voice, signal, withinMs, attempt = 0, book }: { apiKey: string; voice: string; signal: AbortSignal; withinMs: number; attempt?: number; book?: Book }): Promise<Buffer> {
  const about = await aboutChute(VOICE_CHUTE.id)
  if (!about || about.gone || !about.confidential) throw new MediaError('model_unavailable', !about ? 'nobody says where the voice runs' : about.gone ? 'the voice is gone' : 'the voice is not on confidential hardware')
  return fetchFile(VOICE_CHUTE, { text, voice }, 'audio/', { apiKey, signal, withinMs, job: 'voice', attempt, book })
}

export const EVERY_CHUTE = [...PICTURE_CHUTES, FACE_CHUTE, VOICE_CHUTE]
