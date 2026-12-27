import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/lib/db'
import { textFirst } from '@/lib/first-texts'
import type { User } from '@/lib/generated/prisma/client'
import { bond, getThread } from '@/lib/matches'
import { fakeMedia } from '../helpers/media'
import { guest, rowOf, say } from './helpers'

const HOUR = 3_600_000
const always = () => 0
let asked: string[]
let answer: string
let duringWrite: () => Promise<unknown>

/** A time zone where it is that hour right now. */
const zoneAt = (hour: number) => {
  const ahead = ((hour - new Date().getUTCHours() + 36) % 24) - 12
  return `Etc/GMT${ahead >= 0 ? '-' : '+'}${Math.abs(ahead)}`
}

beforeEach(async () => {
  asked = []
  answer = 'the kettle has started whistling in b flat. thought you should know'
  duringWrite = async () => {}
  vi.stubEnv('LLM_PROVIDER', 'mock')
  vi.stubEnv('LLM_MODELS', '')
  vi.stubEnv('CHUTES_API_KEY', 'test')
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const media = fakeMedia(url)
    if (media) return media
    const body = String(init.body)
    const safety = JSON.parse(body).messages[0].content.startsWith('You are a safety classifier')
    if (!safety) {
      asked.push(body)
      await duringWrite()
    }
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: safety ? 'SAFE' : answer } }] })}\n\n`)
  })
  // Everyone from other tests is left alone.
  await db.user.updateMany({ data: { textsFirst: false } })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

/** Talked to them, read the answer, and left. */
async function friends(slugs = ['walt'], { hoursAgo = 2, hour = 14 } = {}) {
  const { id } = await guest()
  const user = await db.user.update({ where: { id }, data: { timezone: zoneAt(hour) } })
  for (const slug of slugs) {
    await bond(user, slug)
    await say(user, 'my sister is moving to Leeds on Friday', { slug })
  }
  await db.message.updateMany({ where: { match: { userId: id }, kind: { in: ['TEXT', 'VOICE'] } }, data: { openedAt: new Date() } })
  await wait(user, hoursAgo)
  vi.stubEnv('LLM_PROVIDER', '')
  return user
}
const wait = async (user: User, hours: number) => {
  for (const match of await db.match.findMany({ where: { userId: user.id } })) {
    const back = (at: Date | null) => at && new Date(at.getTime() - hours * HOUR)
    await db.match.update({ where: { id: match.id }, data: { saidAt: back(match.saidAt), textedAt: back(match.textedAt) } })
  }
}
const textFrom = async (user: User, slug = 'walt') => (await getThread(user, slug)).messages.filter((message) => message.text === answer).length

describe('a text out of the blue', () => {
  it('arrives unread, knowing what was said and where they are', async () => {
    const user = await friends()
    expect(await textFirst(new Date(), always)).toBe(1)
    expect(await rowOf(user, 'walt')).toMatchObject({ status: 'new-chat', preview: answer })
    expect(asked).toHaveLength(1)
    expect(asked[0]).toContain('moving to Leeds')
    expect(asked[0]).toContain('You are texting them first')
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).chatUsed).toBe(1)
  })
  it('is never followed by another until it is answered', async () => {
    const user = await friends()
    await textFirst(new Date(), always)
    await db.message.updateMany({ where: { match: { userId: user.id } }, data: { openedAt: new Date() } })
    await wait(user, 30)
    expect(await textFirst(new Date(), always)).toBe(0)
    vi.stubEnv('LLM_PROVIDER', 'mock')
    await say(user, 'ha, which key', { slug: 'walt' })
    vi.stubEnv('LLM_PROVIDER', '')
    await wait(user, 5)
    // Never the same line twice.
    expect(await textFirst(new Date(), always)).toBe(0)
    // A line thrown away still counts toward the day, so a stubborn model cannot run up a bill.
    expect(await db.rateBucket.count({ where: { key: `text-first:${user.id}`, count: 2 } })).toBe(1)
    await db.rateBucket.deleteMany({ where: { key: `text-first:${user.id}` } })
    answer = 'found your sister’s town on the old route map'
    expect(await textFirst(new Date(), always)).toBe(1)
  })
  it('comes from one person at a time, twice a day at most', async () => {
    const user = await friends(['walt', 'bee', 'noor'])
    expect(await textFirst(new Date(), always)).toBe(1)
    expect(await textFirst(new Date(), always)).toBe(0)
    await wait(user, 4)
    expect(await textFirst(new Date(), always)).toBe(1)
    await wait(user, 4)
    expect(await textFirst(new Date(), always)).toBe(0)
  })
  it('is sent once when two servers look at the same time', async () => {
    const user = await friends()
    const sent = await Promise.all([textFirst(new Date(), always), textFirst(new Date(), always)])
    expect(sent.reduce((sum, count) => sum + count)).toBe(1)
    expect(await textFrom(user)).toBe(1)
  })
})

describe('a late text from After Dark', () => {
  const met = (options = {}) => friends(['night-rio'], { hour: 22, ...options })
  it('comes in the evening, and says where they are', async () => {
    answer = 'they’re playing your song and I’m wasting it on Kit. come down'
    const user = await met()
    expect(await textFirst(new Date(), always)).toBe(1)
    expect(await textFrom(user, 'night-rio')).toBe(1)
    expect(asked[0]).toContain('The Undertow')
    expect(asked[0]).toContain('They are not here tonight')
  })
  it('never comes by day, or in the small hours', async () => {
    for (const hour of [3, 14, 20]) {
      await met({ hour })
      asked = []
      expect(await textFirst(new Date(), always), `${hour}`).toBe(0)
      expect(asked, `${hour}`).toEqual([])
    }
  })
  it('never goes to somebody who has not said they are an adult', async () => {
    const user = await met()
    await db.user.update({ where: { id: user.id }, data: { ageConfirmedAt: null } })
    expect(await textFirst(new Date(), always)).toBe(0)
    expect(asked).toEqual([])
  })
  it('is thrown away when it goes too far', async () => {
    answer = 'come over and spend the night with me'
    const user = await met()
    expect(await textFirst(new Date(), always)).toBe(0)
    expect(await textFrom(user, 'night-rio')).toBe(0)
  })
})

describe('nobody texts', () => {
  it.each([
    ['at night', { hour: 23 }],
    ['early in the morning', { hour: 6 }],
    ['minutes after talking', { hoursAgo: 0.5 }],
    ['someone who has been gone for over a week', { hoursAgo: 24 * 8 }],
  ])('%s', async (_, options) => {
    await friends(['walt'], options)
    expect(await textFirst(new Date(), always)).toBe(0)
    expect(asked).toEqual([])
  })
  it('someone who turned it off, is locked out, or had a bad day', async () => {
    for (const data of [{ textsFirst: false }, { lockedAt: new Date() }]) {
      const user = await friends()
      await db.user.update({ where: { id: user.id }, data })
      expect(await textFirst(new Date(), always)).toBe(0)
    }
    const user = await friends()
    await db.safetyEvent.create({ data: { userId: user.id, category: 'SELF_HARM', direction: 'INPUT', rule: 'test' } })
    expect(await textFirst(new Date(), always)).toBe(0)
  })
  it('with something of theirs still unread', async () => {
    const user = await friends()
    await db.message.updateMany({ where: { match: { userId: user.id }, role: 'SPIRIT' }, data: { openedAt: null } })
    expect(await textFirst(new Date(), always)).toBe(0)
  })
  it('over someone who started typing first', async () => {
    const user = await friends()
    duringWrite = () => db.match.updateMany({ where: { userId: user.id }, data: { saidAt: new Date() } })
    expect(await textFirst(new Date(), always)).toBe(0)
    expect(await textFrom(user)).toBe(0)
  })
  it('to complain that it was quiet', async () => {
    answer = 'you never answered me. sandwich, yes or no'
    const user = await friends()
    expect(await textFirst(new Date(), always)).toBe(0)
    expect(await textFrom(user)).toBe(0)
  })
  it('anything explicit', async () => {
    answer = 'thinking about you naked and fucking you'
    const user = await friends()
    expect(await textFirst(new Date(), always)).toBe(0)
    expect(await textFrom(user)).toBe(0)
  })
})
