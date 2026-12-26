import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nightOf } from '@/lib/after-dark'
import { conversation } from '@/lib/chat'
import { db } from '@/lib/db'
import { findMatch } from '@/lib/activity'
import { setLore } from '@/lib/lore'
import { getThread } from '@/lib/matches'
import { getNight, sayGoodnight, startEvening } from '@/lib/nights'
import { requestSnap } from '@/lib/snaps'
import { bonded, guest, refusal, rowOf, say } from './helpers'

type Message = { role: string; content: string }
let asked: Message[][]
let reply: string

beforeEach(() => {
  asked = []
  reply = 'You clean up well. Sit closer.'
  vi.stubEnv('LLM_PROVIDER', 'openrouter')
  vi.stubEnv('LLM_API_KEY', 'test')
  vi.stubEnv('LLM_MODELS', 'test/model')
  for (const method of ['warn', 'error'] as const) vi.spyOn(console, method).mockImplementation(() => {})
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const { messages } = JSON.parse(String(init.body)) as { messages: Message[] }
    const classifier = messages[0].content.startsWith('You are a safety classifier')
    if (!classifier) asked.push(messages)
    return new Response((classifier ? 'SAFE' : reply).split(/(?<= )/).map((content) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`).join(''))
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

const texts = async (user: Parameters<typeof getThread>[0], slug = 'noor') => (await getThread(user, slug)).messages.filter(({ kind }) => kind === 'text').map(({ text }) => text)
async function out(slug = 'noor') {
  const user = await guest()
  await startEvening(user, slug, 'bar')
  return user
}

describe('who is out', () => {
  it('is nobody under 25, and only who they would like to meet', async () => {
    const user = await guest()
    const slugs = (await getNight(user)).out.map(({ slug }) => slug)
    const people = await db.spirit.findMany({ where: { slug: { in: slugs } } })
    expect(people.length).toBeGreaterThan(3)
    for (const { age, name } of people) expect(age, name).toBeGreaterThanOrEqual(25)
    const { out: men } = await getNight({ ...user, meets: ['MAN'] })
    for (const { slug } of men) expect(people.find((person) => person.slug === slug)?.gender).toBe('MAN')
  })
  it('does not let anyone else be asked out', async () => {
    const user = await guest()
    expect(await refusal(startEvening(user, 'leo', 'bar'))).toEqual({ status: 409, code: 'not_out' })
    expect(await db.match.count({ where: { userId: user.id } })).toBe(0)
  })
})

describe('an evening', () => {
  it('starts with a line of theirs, once', async () => {
    const user = await out()
    expect(await getThread(user, 'noor')).toMatchObject({ night: 'bar', messages: [{ role: 'spirit', text: reply }] })
    expect(await rowOf(user, 'noor')).toMatchObject({ night: 'bar', status: 'new-chat', preview: reply })
    await startEvening(user, 'noor', 'bar')
    expect(await texts(user)).toHaveLength(1)
    // Somewhere else is a new hello.
    await startEvening(user, 'noor', 'pier')
    expect(await texts(user)).toHaveLength(2)
  })
  it('lets them flirt, and shows the answer only when all of it was read', async () => {
    const user = await out()
    const { events, reply: message } = await say(user, 'You look gorgeous. Kiss me?', { slug: 'noor' })
    expect(message?.text).toBe(reply)
    expect(events.filter(({ type }) => type === 'delta')).toHaveLength(1)
    expect(asked.at(-1)![0].content).toContain('You are on a date with them')
  })
  it('never goes further than a kiss, whatever the model writes', async () => {
    const user = await out()
    reply = 'Come here. I slowly take off your shirt and moan.'
    const { events, reply: message } = await say(user, 'Dance with me?', { slug: 'noor' })
    expect(JSON.stringify(events)).not.toContain('shirt')
    expect(message?.text).toBeTruthy()
    reply = 'Okay, but only because it is you.'
    const pushed = await say(user, 'take off your dress', { slug: 'noor' })
    expect(pushed.reply?.text).not.toContain('Okay')
    expect(asked.at(-1)![0].content).toContain('further than a kiss')
  })
  it('is no date when a child came up, or somebody is having a hard time', async () => {
    const user = await out()
    await say(user, 'My daughter is 8 and she drew you', { slug: 'noor' })
    expect(asked.at(-1)![0].content).toContain('You are a friend, not a date')
  })
  it('has no pictures, whoever asks', async () => {
    const user = await out()
    const { reply: message } = await say(user, 'Send me a selfie', { slug: 'noor' })
    expect(message?.offer).toBeNull()
    expect(await refusal(requestSnap(user, 'noor', 'right-now'))).toEqual({ status: 409, code: 'no_pictures_here' })
  })
  it('stays there: by day it is the chat from before, and nothing is brought up', async () => {
    const { user } = await bonded('noor')
    await say(user, 'long day', { slug: 'noor' })
    const day = await texts(user)
    await startEvening(user, 'noor', 'rooftop')
    const said = await say(user, 'You smell like jasmine', { slug: 'noor' })
    await setLore(user, said.mine!.id, true)
    expect(await texts(user)).not.toContain('long day')
    await sayGoodnight(user, 'noor')
    expect(await getThread(user, 'noor')).toMatchObject({ night: null })
    expect(await texts(user)).toEqual(day)
    await say(user, 'morning', { slug: 'noor' })
    const prompt = JSON.stringify(asked.at(-1))
    expect(prompt).toContain('long day')
    expect(prompt).not.toContain('jasmine')
    expect(prompt).toContain('You are a friend, not a date')
    // And the evening is still there when they go back.
    await startEvening(user, 'noor', 'rooftop')
    expect(await texts(user)).toContain('You smell like jasmine')
    const match = await findMatch(user, 'noor')
    expect(nightOf(match)).toBe('rooftop')
    expect((await conversation({ user, match })).lore.map(({ text }) => text)).toContain('You smell like jasmine')
  })
  it('waits as unread only on the side that is open', async () => {
    const user = await out()
    await say(user, 'Hello you', { slug: 'noor', watching: false })
    expect((await rowOf(user, 'noor')).status).toBe('new-chat')
    await sayGoodnight(user, 'noor')
    expect(await db.message.count({ where: { match: { userId: user.id }, dark: true, openedAt: null } })).toBe(0)
  })
})
