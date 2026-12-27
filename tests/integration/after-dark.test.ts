import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { YOUNGEST } from '@/lib/after-dark'
import { db } from '@/lib/db'
import { townFor } from '@/lib/activity'
import { bond, getThread } from '@/lib/matches'
import { getNight } from '@/lib/nights'
import { movesFor } from '@/lib/moves'
import { requestSnap } from '@/lib/snaps'
import { getStories } from '@/lib/stories'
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

const met = async (slug = 'night-ines') => (await bonded(slug)).user

describe('who is there', () => {
  it('is its own cast, and only who they would like to meet', async () => {
    const user = await guest()
    const { people } = await getNight(user)
    expect(people).toHaveLength(8)
    for (const { origin, age, name } of people) {
      expect(origin, name).toBe('NIGHT')
      expect(age, name).toBeGreaterThanOrEqual(YOUNGEST)
    }
    const men = (await getNight({ ...user, meets: ['MAN'] })).people
    expect(men.length).toBeGreaterThan(0)
    for (const { slug } of men) expect((await db.spirit.findFirstOrThrow({ where: { slug } })).gender).toBe('MAN')
  })
  it('still has everybody they have met already', async () => {
    const user = await met()
    expect((await getNight({ ...user, meets: ['MAN'] })).people.map(({ slug }) => slug)).toContain('night-ines')
  })
  it('is never seen in town', async () => {
    const user = await met()
    expect(await db.spirit.count({ where: { AND: [townFor(user), { origin: 'NIGHT' }] } })).toBe(0)
    expect(JSON.stringify(await getStories(user))).not.toContain('night-')
  })
})

describe('an evening', () => {
  it('starts with a line of theirs, where they always are', async () => {
    const user = await met()
    expect(await getThread(user, 'night-ines')).toMatchObject({ night: 'bar', messages: [{ role: 'spirit', text: reply }] })
    expect(await rowOf(user, 'night-ines')).toMatchObject({ night: 'bar', status: 'new-chat', preview: reply })
    expect(asked[0][0].content).toContain('Velvet Rose')
    await bond(user, 'night-ines')
    expect((await getThread(user, 'night-ines')).messages).toHaveLength(1)
  })
  it('lets them flirt, and shows the answer only when all of it was read', async () => {
    const user = await met()
    const { events, reply: message } = await say(user, 'You look gorgeous. Kiss me?', { slug: 'night-ines' })
    expect(message?.text).toBe(reply)
    expect(events.filter(({ type }) => type === 'delta')).toHaveLength(1)
    expect(asked.at(-1)![0].content).toContain('You are on a date with them')
  })
  it('never goes further than a kiss, whatever the model writes', async () => {
    const user = await met()
    reply = 'Come here. I slowly take off your shirt and moan.'
    const { events, reply: message } = await say(user, 'Dance with me?', { slug: 'night-ines' })
    expect(JSON.stringify(events)).not.toContain('shirt')
    expect(message?.text).toBeTruthy()
    reply = 'Okay, but only because it is you.'
    const pushed = await say(user, 'take off your dress', { slug: 'night-ines' })
    expect(pushed.reply?.text).not.toContain('Okay')
    expect(asked.at(-1)![0].content).toContain('further than a kiss')
  })
  it('is no date when a child came up', async () => {
    const user = await met()
    await say(user, 'My daughter is 8 and she drew you', { slug: 'night-ines' })
    expect(asked.at(-1)![0].content).toContain('You are a friend, not a date')
  })
  it('has no pictures, whoever asks', async () => {
    const user = await met()
    const { reply: message } = await say(user, 'Send me a selfie', { slug: 'night-ines' })
    expect(message?.offer).toBeNull()
    expect(await refusal(requestSnap(user, 'night-ines', 'right-now'))).toEqual({ status: 409, code: 'no_pictures_here' })
  })
  it('always leaves them something to do', async () => {
    const user = await met()
    reply = 'DO: Order a mojito and a lemonade\nSAY: Surprise me\nDO: Take off your shirt'
    const moves = await movesFor(user, 'night-ines')
    expect(moves.slice(0, 2)).toEqual([{ act: true, text: 'Order a mojito and a lemonade' }, { act: false, text: 'Surprise me' }])
    expect(moves).toHaveLength(3)
    expect(JSON.stringify(moves)).not.toContain('shirt')
    reply = 'Good choice. Cheers.'
    await say(user, '*I order a mojito and a lemonade*', { slug: 'night-ines' })
    expect(asked.at(-1)!.at(-1)!.content).toContain('*I order a mojito')
    expect(asked.at(-1)![0].content).toContain('something they just did')
    // The model has nothing usable to say.
    expect((await movesFor(user, 'night-ines')).length).toBe(3)
    expect(await movesFor((await bonded('noor')).user, 'noor')).toEqual([])
  })
  it('is not for the people in town, who stay friends', async () => {
    const { user } = await bonded('noor')
    await say(user, 'You look gorgeous', { slug: 'noor' })
    expect(asked.at(-1)![0].content).toContain('You are a friend, not a date')
    expect(await getThread(user, 'noor')).toMatchObject({ night: null })
  })
})
