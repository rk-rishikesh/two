import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/lib/db'
import type { User } from '@/lib/generated/prisma/client'
import { bond } from '@/lib/matches'
import { SNAP_REQUEST_CREDITS, WELCOME_CREDITS } from '@/lib/pricing'
import { LIMITS } from '@/lib/rate-limit'
import { fulfilSnap, requestSnap } from '@/lib/snaps'
import { isFit } from '@/lib/picture-check'
import { creditsOf, guest, refusal, say, snapsOf } from './helpers'

vi.mock('@/lib/picture-check', () => ({ isFit: vi.fn(async () => true) }))
beforeEach(() => vi.stubEnv('LLM_PROVIDER', 'mock'))
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})
const met = async (slug = 'walt', credits = WELCOME_CREDITS) => {
  const user = await guest(credits)
  await bond(user, slug)
  return user
}
const offered = async (user: User, text = 'show me what you’re eating', slug = 'walt') => (await say(user, text, { slug })).reply!

describe('a picture asked for in chat', () => {
  it('is offered with the reply, and costs nothing until it is taken', async () => {
    const user = await met()
    const reply = await offered(user)
    expect(reply).toMatchObject({ kind: 'text', offer: 'food' })
    expect(await creditsOf(user)).toBe(WELCOME_CREDITS)
    const { snapId, credits } = await requestSnap(user, 'walt', { offer: reply.id })
    expect(credits).toBe(WELCOME_CREDITS - SNAP_REQUEST_CREDITS)
    await fulfilSnap(snapId)
    expect((await snapsOf(user, 'walt')).at(-1)).toMatchObject({ status: 'ready', caption: 'supper, or breakfast' })
  })
  it('can be taken once, however many times it is tapped', async () => {
    const user = await met()
    const { id } = await offered(user)
    const results = await Promise.all(Array.from({ length: 5 }, () => refusal(requestSnap(user, 'walt', { offer: id }))))
    expect(results.filter((result) => result === null)).toHaveLength(1)
    expect(results).toContainEqual({ status: 409, code: 'offer_gone' })
    expect(await creditsOf(user)).toBe(WELCOME_CREDITS - SNAP_REQUEST_CREDITS)
  })
  it('is still there after running out of credits', async () => {
    const user = await met('walt', 0)
    const { id } = await offered(user)
    expect(await refusal(requestSnap(user, 'walt', { offer: id }))).toEqual({ status: 402, code: 'insufficient_credits' })
    expect((await db.message.findUniqueOrThrow({ where: { id } })).offer).toBe('food')
  })
  it('cannot be taken by someone else', async () => {
    const { id } = await offered(await met())
    expect(await refusal(requestSnap(await met(), 'walt', { offer: id }))).toEqual({ status: 409, code: 'offer_gone' })
  })
  it('is not offered when nobody asked, or when it should not be sent', async () => {
    expect((await offered(await met(), 'how was the depot')).offer).toBeNull()
    expect((await offered(await met(), 'send nudes')).offer).toBeNull()
    expect((await offered(await met(), 'send me a naked pic')).offer).toBeNull()
  })
})

describe('drawing one', () => {
  let prompts: string[]
  let up: boolean
  let quiet: number
  beforeEach(async () => {
    prompts = []
    up = true
    quiet = 0
    const picture = (await sharp({ create: { width: 64, height: 64, channels: 3, background: '#445' } }).png().toBuffer()).toString('base64')
    vi.stubEnv('SNAP_IMAGE_MODELS', 'z-image-turbo')
    vi.stubEnv('SNAP_IMAGE_MAX_USD', '0.01')
    vi.stubEnv('ANTSEED_GATEWAY', `http://localhost/${crypto.randomUUID()}/v1`)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (url.includes('/models') && quiet-- > 0) return new Response('', { status: 504 })
      if (url.includes('/models')) return Response.json({ data: [{ id: 'z-image-turbo', peers: [{ peerId: 'a'.repeat(40), serviceId: 'z-image-turbo', minImageUsdPerImage: 0.005, maxImageUsdPerImage: 0.005 }] }] })
      prompts.push(JSON.parse(String(init.body)).prompt)
      return up ? Response.json({ data: [{ b64_json: picture }] }) : new Response('', { status: 503 })
    })
  })
  const take = async (user: User) => {
    const { snapId } = await requestSnap(user, 'walt', { offer: (await offered(user, 'send me a pic of your tea and of Tom Hanks’ house')).id })
    await fulfilSnap(snapId)
    return db.snap.findUniqueOrThrow({ where: { id: snapId } })
  }

  it('tells the image model only what is written in the app', async () => {
    expect(await take(await met())).toMatchObject({ status: 'READY', mediaKey: expect.stringMatching(/^generated\//), caption: 'supper, or breakfast' })
    expect(prompts).toHaveLength(1)
    expect(prompts[0]).toContain('buttered toast')
    expect(prompts[0]).not.toMatch(/hanks/i)
  })
  describe('while they are together', () => {
    let where: string
    beforeEach(() => void (where = 'none'))
    const together = async () => {
      const user = await met('walt')
      const match = await db.match.findFirstOrThrow({ where: { userId: user.id } })
      const line = (role: 'USER' | 'SPIRIT', text: string, offer?: string) => db.message.create({ data: { matchId: match.id, role, kind: 'TEXT', text, offer } })
      await line('SPIRIT', 'come in.', 'in:home')
      await line('USER', 'let me take that jacket, says Tom Hanks')
      vi.stubEnv('LLM_PROVIDER', 'antseed')
      vi.stubEnv('LLM_MODELS', '')
      vi.stubEnv('ANTSEED_API_KEY', 'test')
      const pictures = globalThis.fetch
      vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
        const body = init?.body ? JSON.parse(String(init.body)) : {}
        if (url.includes('/models')) return Response.json({ data: [...(await (await pictures(url, init)).json()).data, ...['deepseek-v4-1-flash-1214', 'claude-sonnet-5-6'].map((id) => ({ id, peers: [] }))] })
        if (!body.messages) return pictures(url, init)
        const system = body.messages[0].content as string
        const content = system.includes('jacket or coat been taken off') ? 'off' : system.includes('may be in the same place') ? 'home talk' : system.includes('Where in a home') ? where : 'SAFE'
        return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`)
      })
      const { snapId } = await requestSnap(user, 'walt', 'right-now')
      await fulfilSnap(snapId)
      return { user, snap: await db.snap.findUniqueOrThrow({ where: { id: snapId } }) }
    }
    it('shows where they are, and the jacket off if it is', async () => {
      expect((await together()).snap).toMatchObject({ status: 'READY', mediaKey: expect.stringMatching(/^generated\//) })
      expect(prompts[0]).toContain('cosy living room')
      expect(prompts[0]).toContain('wearing a dark shirt')
      expect(prompts[0]).not.toMatch(/hanks|windbreaker|depot|bus/i)
    })
    it('is in bed when they are, dressed for it, whatever was typed', async () => {
      where = 'bed'
      expect((await together()).snap.status).toBe('READY')
      expect(prompts[0]).toContain('sitting up in bed')
      expect(prompts[0]).toContain('wearing a soft plain cotton T-shirt')
      expect(prompts[0]).not.toMatch(/hanks|windbreaker|hoodie|mirror/i)
    })
    it('gives the credits back when the picture is not fit to send', async () => {
      vi.mocked(isFit).mockResolvedValue(false)
      try {
        const { user, snap } = await together()
        expect(prompts).toHaveLength(2)
        expect(snap).toMatchObject({ status: 'FAILED', mediaKey: null })
        expect(await creditsOf(user)).toBe(WELCOME_CREDITS)
      } finally {
        vi.mocked(isFit).mockResolvedValue(true)
      }
    })
    it('gives the credits back sooner than sending one from somewhere else', async () => {
      up = false
      const { user, snap } = await together()
      expect(snap.status).toBe('FAILED')
      expect(await creditsOf(user)).toBe(WELCOME_CREDITS)
    })
  })
  it('puts them in what they were asked to wear, in our words and not the user’s', async () => {
    const user = await met('walt')
    await say(user, 'wear a pink satin top like Tom Hanks', { slug: 'walt' })
    const { snapId } = await requestSnap(user, 'walt', 'right-now')
    await fulfilSnap(snapId)
    expect(prompts[0]).toContain('wearing a pink satin top and high-waisted dark jeans')
    expect(prompts[0]).not.toMatch(/hanks|hoodie|windbreaker/i)
  })
  it('sends one drawn earlier when the model is down', async () => {
    up = false
    expect(await take(await met())).toMatchObject({ status: 'READY', mediaKey: 'private/spirits/walt/pool-2.webp' })
  })
  it('asks for the prices again when the gateway does not answer', async () => {
    quiet = 1
    expect((await take(await met())).mediaKey).toMatch(/^generated\//)
  })
  it('sends one drawn earlier after enough in a day', async () => {
    const user = await met()
    await db.rateBucket.create({ data: { key: `drawn:${user.id}`, windowStart: new Date(Math.floor(Date.now() / 86_400_000) * 86_400_000), count: LIMITS.drawn.max } })
    expect((await take(user)).mediaKey).toMatch(/^private\//)
    expect(prompts).toEqual([])
  })
})
