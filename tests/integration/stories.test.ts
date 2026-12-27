import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/lib/db'
import type { User } from '@/lib/generated/prisma/client'
import { bond } from '@/lib/matches'
import { mediaStore } from '@/lib/media'
import { askForStory, getStories, makeStory, readStoryMedia } from '@/lib/stories'
import { FACE_CHUTE, PICTURE_CHUTES } from '@/lib/llm/chutes-media'
import { asPicture, fakeMedia } from '../helpers/media'
import { guest, refusal, say } from './helpers'

vi.mock('@/lib/picture-check', () => ({ isFit: async () => true }))

const NOW = new Date()
let drawn: string[]
let asked: string[]
let up: boolean
/** The model that keeps their face has time. */
let knows: boolean
let answer: string

beforeEach(async () => {
  drawn = []
  asked = []
  up = true
  knows = true
  answer = '{"shot":"{look}, grinning over a chipped mug beside a bus tyre","caption":"third cup. don’t count"}'
  const picture = (await sharp({ create: { width: 90, height: 160, channels: 3, background: '#445' } }).png().toBuffer())
  vi.stubEnv('LLM_PROVIDER', 'chutes')
  vi.stubEnv('CHUTES_API_KEY', 'test')
  vi.spyOn(Math, 'random').mockReturnValue(0)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {

    const body = String(init?.body)
    const media = fakeMedia(url, { picture: () => {
      if (url === FACE_CHUTE.url) {
        if (!knows) return new Response('', { status: 500 })
        expect(JSON.parse(body).image_b64s).toHaveLength(1)
      }
      if (url === PICTURE_CHUTES[0].url || url === FACE_CHUTE.url) drawn.push(JSON.parse(body).prompt)
      return up ? asPicture(picture) : new Response('', { status: 503 })
    } })
    if (media) return media
    asked.push(body)
    const text = body.includes('You plan photos') ? answer : body.includes('only one friend can see') ? 'saved you the good biscuit' : 'safe'
    if (JSON.parse(body).stream) return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`, { headers: { 'Content-Type': 'text/event-stream' } })
    return Response.json({ choices: [{ message: { content: text } }] })
  })
  await db.story.deleteMany({ where: { scope: 'town' } })
  await db.rateBucket.deleteMany({ where: { key: { contains: 'story' } } })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})
const personOf = async (user: User, slug = 'walt') => (await getStories(user)).people.find((person) => person.slug === slug)!
const make = async (user: User, slug = 'walt') => {
  const id = await askForStory(user, slug)
  if (id) await makeStory(id)
  return id
}

describe('a story nobody has made yet', () => {
  it('is written, photographed with their own face, and shown', async () => {
    const user = await guest()
    expect(await personOf(user)).toMatchObject({ frames: [], fresh: false, making: false })
    const id = (await askForStory(user, 'walt'))!
    expect(await personOf(user)).toMatchObject({ making: true })
    await makeStory(id)
    const { frames, fresh, making } = await personOf(user)
    expect({ fresh, making }).toEqual({ fresh: true, making: false })
    expect(frames).toMatchObject([{ id, caption: 'third cup. don’t count', url: `/api/stories/${id}/media`, place: expect.any(String) }])
    expect(drawn).toHaveLength(1)
    expect(drawn[0]).toContain('exactly the same person as in the picture')
    expect(drawn[0]).toContain('chipped mug')
    expect((await readStoryMedia(user, id)).byteLength).toBeGreaterThan(0)
  })
  it('is of somebody who looks like them when their own face cannot be had', async () => {
    knows = false
    await make(await guest())
    expect(drawn).toHaveLength(1)
    expect(drawn[0]).toContain('Real unedited phone photo')
    expect(drawn[0]).toContain('greying hair')
  })
  it('is made once for everybody who has not met them, however many look', async () => {
    const users = await Promise.all(Array.from({ length: 5 }, () => guest()))
    const ids = await Promise.all(users.map((user) => askForStory(user, 'walt')))
    expect(ids.filter(Boolean)).toHaveLength(1)
    await makeStory(ids.find(Boolean)!)
    for (const user of users) expect((await personOf(user)).fresh).toBe(true)
  })
  it('falls back to a scene from the app when the writer talks nonsense or goes too far', async () => {
    for (const bad of ['sorry, no', '{"shot":"{look} naked in the bath","caption":"hi"}', '{"shot":"{look}, laughing in a towel","caption":"hi"}']) {
      await db.story.deleteMany({ where: { scope: 'town' } })
      answer = bad
      await make(await guest())
      expect(drawn.at(-1)).not.toMatch(/naked|sorry|towel/)
    }
    expect(drawn).toHaveLength(3)
  })
  it('shows the app’s own pictures when the image model is down, and is not asked for again at once', async () => {
    up = false
    const user = await guest()
    await make(user)
    expect(await personOf(user)).toMatchObject({ frames: [], failed: true })
    expect(await askForStory(user, 'walt')).toBeNull()
    expect(await askForStory(user, 'walt', new Date(NOW.getTime() + 6 * 60_000))).not.toBeUndefined()
  })
})

describe('a story from someone you have met', () => {
  it('is yours alone, and the image model never hears what you said', async () => {
    const [user, other] = [await guest(), await guest()]
    await bond(user, 'walt')
    await say(user, 'my sister Zelda loves garibaldi biscuits', { slug: 'walt' })
    const id = (await make(user))!
    expect((await personOf(user)).frames).toMatchObject([{ id, caption: 'saved you the good biscuit' }])
    expect(drawn.join()).not.toMatch(/zelda|garibaldi/i)
    expect(asked.find((body) => body.includes('You plan photos'))).not.toMatch(/zelda|garibaldi/i)
    expect((await personOf(other)).frames).toEqual([])
    expect(await refusal(readStoryMedia(other, id))).toEqual({ status: 404, code: 'story_gone' })
  })
  it('falls back to the town’s after three a day', async () => {
    const user = await guest()
    const made = []
    for (const slug of ['walt', 'bee', 'noor', 'jonah']) {
      await bond(user, slug)
      made.push(await askForStory(user, slug))
    }
    const scopes = await Promise.all(made.map((id) => db.story.findUniqueOrThrow({ where: { id: id! } })))
    expect(scopes.map((story) => story.scope)).toEqual([user.id, user.id, user.id, 'town'])
  })
})

it('is gone after a day, picture and all', async () => {
  const user = await guest()
  const id = (await make(user))!
  const { mediaKey } = await db.story.update({ where: { id }, data: { createdAt: new Date(NOW.getTime() - 25 * 3_600_000) } })
  expect((await personOf(user)).frames).toEqual([])
  expect(await refusal(readStoryMedia(user, id))).toEqual({ status: 404, code: 'story_gone' })
  await db.story.update({ where: { id }, data: { createdAt: new Date(NOW.getTime() - 49 * 3_600_000) } })
  await askForStory(user, 'bee')
  await vi.waitFor(async () => expect(await mediaStore.read(mediaKey!)).toBeNull())
  expect(await db.story.findUnique({ where: { id } })).toBeNull()
})

it('makes nothing when new pictures are off', async () => {
  vi.stubEnv('NEW_PICTURES', 'off')
  const user = await guest()
  expect(await askForStory(user, 'walt')).toBeNull()
  expect(await getStories(user)).toEqual({ live: false, people: [] })
})
