/** Answers for the parts of Chutes that are not a chat: what a chute is, and what it makes. Null for anything else. */
export function fakeMedia(url: string, { picture, voice, plain = false }: { picture?: () => Response | Promise<Response>; voice?: () => Response | Promise<Response>; plain?: boolean } = {}): Response | Promise<Response> | null {
  // Without the list, the usual model names are used.
  if (url.endsWith('/v1/models')) return new Response('', { status: 503 })
  if (url.startsWith('https://api.chutes.ai/chutes/')) return Response.json({ tee: !plain, disabled: false, current_estimated_price: { usd: { second: 0.001 } } })
  if (url.endsWith('.chutes.ai/generate') || url.endsWith('.chutes.ai/image/flux')) return picture?.() ?? new Response('', { status: 503 })
  if (url.endsWith('.chutes.ai/tts/kokoro')) return voice?.() ?? new Response('', { status: 503 })
  return null
}
export const asPicture = (bytes: Uint8Array) => new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'image/png' } })
export const asVoice = (bytes: Uint8Array) => new Response(new Uint8Array(bytes), { headers: { 'Content-Type': 'audio/wav' } })
