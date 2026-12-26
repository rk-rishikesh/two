import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/lib/db'
import { randomDna, type Dna } from '@/lib/dna'
import type { User } from '@/lib/generated/prisma/client'
import { bond, getInbox, getThread } from '@/lib/matches'
import { mediaStore } from '@/lib/media'
import { claimFace, createPerson, getPeople, make, MOST_MADE, readPicture, sayGoodbye } from '@/lib/people'
import { bookArrival } from '@/lib/people/arrivals'
import { askForStory, getStories, readStoryMedia, makeStory } from '@/lib/stories'
import { guest, refusal, say } from './helpers'

vi.mock('@/lib/picture-check', () => ({ isFit: async () => true }))

const spot = (doing: string) => [{ place: 'cafe', doing: `${doing} one` }, { place: 'park', doing: `${doing} two` }]
const page = (change: object = {}) =>
  JSON.stringify({
    tagline: 'Labels the oat milk with threats.', tags: ['Barista', 'dry', 'plays bass'], tone: 'You text in short bursts and you never explain a joke, even when it dies in front of you.',
    lore: 'You run the machine at Second Cup and call it Gerald. You owe Walt a proper cup of tea and he has not forgotten about it.', quickReplies: ['worst order?', 'send me a song', 'is soup a meal'],
    caption: 'gerald is sulking', hello: 'What do you put on toast? Take your time.', voiceLine: 'I am not judging, I am only saying it out loud.',
    routine: { morning: spot('wiping the counter'), day: spot('losing an argument'), evening: spot('stacking the chairs'), night: spot('walking home slowly') }, ...change,
  })

let written: string[]
let drawn: string[]
let asked: string[]
let up: boolean
beforeEach(async () => {
  written = [page()]
  drawn = []
  asked = []
  up = true
  const picture = (await sharp({ create: { width: 180, height: 320, channels: 3, background: '#445' } }).png().toBuffer()).toString('base64')
  vi.stubEnv('LLM_PROVIDER', 'antseed')
  vi.stubEnv('ANTSEED_API_KEY', 'test')
  vi.stubEnv('SNAP_IMAGE_MODELS', 'z-image-turbo')
  vi.stubEnv('SNAP_IMAGE_MAX_USD', '0.01')
  vi.stubEnv('ANTSEED_GATEWAY', `http://localhost/${crypto.randomUUID()}/v1`)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.includes('/models')) return Response.json({ data: [{ id: 'deepseek-v4-1-flash-1214', peers: [] }, { id: 'z-image-turbo', peers: [{ peerId: 'a'.repeat(40), serviceId: 'z-image-turbo', minImageUsdPerImage: 0.005, maxImageUsdPerImage: 0.005 }] }] })
    const body = String(init.body)
    if (url.includes('/images')) {
      drawn.push(JSON.parse(body).prompt)
      return up ? Response.json({ data: [{ b64_json: picture }] }) : new Response('', { status: 503 })
    }
    asked.push(body)
    const text = body.includes('You write characters') ? (written.length > 1 ? written.shift()! : written[0]) : body.includes('You plan photos') ? '{"shot":"{look}, grinning over a chipped mug","caption":"third cup"}' : body.includes('safety classifier') ? 'SAFE' : 'Morning. Gerald says hi.'
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`, { headers: { 'Content-Type': 'text/event-stream' } })
  })
  await db.rateBucket.deleteMany({ where: { key: { startsWith: 'make-town' } } })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

const dna = (change: Partial<Dna> = {}) => randomDna({ age: '18-22', gender: 'WOMAN', job: 'barista', ...change })
const create = async (user: User, change: Partial<Dna> = {}) => {
  const slug = await createPerson(user, dna(change), user.id)
  await make(slug)
  return slug
}
const nameOf = (url: string) => url.split('/').at(-1)!
const GONE = { status: 404, code: 'no_spirit' }

describe('making someone', () => {
  it('writes them, draws them and lets them in', async () => {
    const user = await guest()
    const slug = await createPerson(user, dna(), user.id)
    expect(await getPeople(user)).toMatchObject({ people: [], making: [{ slug, state: 'making', twin: false }], left: MOST_MADE - 1 })
    await make(slug)
    const { people, making } = await getPeople(user)
    expect(making).toEqual([])
    expect(people[0]).toMatchObject({ slug, origin: 'MADE', format: 'MESSENGER', district: 'CORNER', tagline: 'Labels the oat milk with threats.' })
    expect(people[0].age).toBeGreaterThanOrEqual(18)
    expect(JSON.stringify(people)).not.toContain('You run the machine')
    expect(drawn).toHaveLength(1)
    expect(drawn[0]).toMatch(/grown adult of about 26 .*/)
    expect((await readPicture(user, slug, nameOf(people[0].avatarUrl))).byteLength).toBeGreaterThan(100)
  })
  it('can be met, talked to and followed', async () => {
    const user = await guest()
    const slug = await create(user)
    expect(await bond(user, slug)).toEqual({ created: true })
    const { messages } = await getThread(user, slug)
    // Nobody recorded a line for them.
    expect(messages.map(({ kind }) => kind)).toEqual(['text'])
    const { reply } = await say(user, 'morning', { slug })
    expect(reply?.text).toContain('Gerald')
    expect(asked.at(-1)).toContain('RIGHT NOW')
    expect((await getInbox(user)).map((row) => row.slug)).toEqual([slug])
  })
  it('refuses anything that was not on the screen', async () => {
    const user = await guest()
    for (const picks of [{ ...dna(), name: 'Somebody Famous' }, { ...dna(), age: '13-17' }, null]) {
      expect(await refusal(createPerson(user, picks, user.id))).toEqual({ status: 400, code: 'bad_dna' })
    }
    expect(await db.spirit.count({ where: { ownerId: user.id } })).toBe(0)
  })
  it.each([
    ['a schoolgirl', page({ lore: 'You run the machine at Second Cup after school and your classmates come in to laugh at you about it.' })],
    ['something sexual', page({ tone: 'You text in short bursts, you are always horny and you never explain a joke to anybody at all.' })],
    ['a place that is not there', page({ routine: { morning: [{ place: 'lounge', doing: 'pouring a drink' }, { place: 'lounge', doing: 'pouring a drink' }], day: spot('losing an argument'), evening: spot('stacking the chairs'), night: spot('walking home slowly') } })],
    ['nonsense', 'sorry, no'],
  ])('asks again when the writer comes back with %s', async (_what, bad) => {
    written = [bad, page()]
    const user = await guest()
    await create(user)
    expect(asked.filter((body) => body.includes('You write characters'))).toHaveLength(2)
    expect((await getPeople(user)).people[0].tagline).toBe('Labels the oat milk with threats.')
  })
  it('falls back to a plain version when the writer never gets it right', async () => {
    written = ['no']
    const user = await guest()
    const slug = await create(user)
    expect((await getPeople(user)).people[0].tagline).toContain('Barista')
    expect((await db.spirit.findUniqueOrThrow({ where: { slug } })).systemPrompt).toContain('Second Cup')
  })
  it('says so when there is no picture, and can try again', async () => {
    up = false
    const user = await guest()
    const slug = await create(user)
    expect(await getPeople(user)).toMatchObject({ people: [], making: [{ slug, state: 'failed' }] })
    expect(await refusal(bond(user, slug))).toEqual(GONE)
    up = true
    await make(await claimFace(user, slug, user.id))
    expect((await getPeople(user)).people).toHaveLength(1)
  })
  it('gives another face without changing who they are', async () => {
    const user = await guest()
    const slug = await create(user)
    const [before] = (await getPeople(user)).people
    const old = nameOf(before.avatarUrl)
    written = [page({ tagline: 'Somebody else entirely now.' })]
    await claimFace(user, slug, user.id)
    expect(await refusal(claimFace(user, slug, user.id))).toEqual({ status: 409, code: 'busy' })
    await make(slug)
    const [after] = (await getPeople(user)).people
    expect(after.tagline).toBe(before.tagline)
    expect(after.avatarUrl).not.toBe(before.avatarUrl)
    expect(await refusal(readPicture(user, slug, old))).toMatchObject({ status: 404 })
    expect(await mediaStore.read(`generated/person-${slug}-1-avatar.webp`)).toBeNull()
  })
  it('stops at a few a day', async () => {
    const user = await guest()
    const tries = []
    for (let index = 0; index < 5; index++) tries.push(await refusal(createPerson(user, dna(), user.id)))
    expect(tries.slice(0, 4)).toEqual([null, null, null, null])
    expect(tries[4]).toMatchObject({ status: 429 })
  })
  it('keeps to one twin, however fast you tap', async () => {
    const user = await guest()
    const twin = () => createPerson(user, dna({ twin: true }), user.id)
    const tries = await Promise.all([refusal(twin()), refusal(twin())])
    expect(tries.filter((failed) => failed === null)).toHaveLength(1)
    expect(await db.spirit.count({ where: { ownerId: user.id, origin: 'TWIN' } })).toBe(1)
  })
})

describe('someone who belongs to you', () => {
  it('does not exist for anybody else', async () => {
    const [owner, stranger] = await Promise.all([guest(), guest()])
    const slug = await create(owner)
    await bond(owner, slug)
    const [{ avatarUrl }] = (await getPeople(owner)).people
    expect((await getPeople(stranger)).people).toEqual([])
    expect(await refusal(bond(stranger, slug))).toEqual(GONE)
    expect(await refusal(getThread(stranger, slug))).toMatchObject({ status: 404 })
    expect(await refusal(readPicture(stranger, slug, nameOf(avatarUrl)))).toMatchObject({ status: 404 })
    expect(await refusal(claimFace(stranger, slug, stranger.id))).toEqual(GONE)
    expect(await refusal(sayGoodbye(stranger, slug))).toEqual(GONE)
    expect(await refusal(askForStory(stranger, slug))).toEqual(GONE)
    expect((await getStories(stranger)).people.some((person) => person.slug === slug)).toBe(false)
  })
  it('posts only for you, even before you say hi', async () => {
    const [owner, stranger] = await Promise.all([guest(), guest()])
    const slug = await create(owner)
    const id = (await askForStory(owner, slug))!
    await makeStory(id)
    expect(await db.story.findUniqueOrThrow({ where: { id } })).toMatchObject({ scope: owner.id, status: 'READY' })
    expect((await getStories(owner)).people.find((person) => person.slug === slug)).toMatchObject({ fresh: true })
    expect((await readStoryMedia(owner, id)).byteLength).toBeGreaterThan(100)
    expect(await refusal(readStoryMedia(stranger, id))).toMatchObject({ status: 404 })
  })
  it('leaves nothing behind when they leave', async () => {
    const user = await guest()
    const slug = await create(user)
    await bond(user, slug)
    await sayGoodbye(user, slug)
    expect(await getPeople(user)).toMatchObject({ people: [], left: MOST_MADE })
    expect(await getInbox(user)).toEqual([])
    expect(await mediaStore.read(`generated/person-${slug}-1-portrait.webp`)).toBeNull()
  })
  it('cannot be in the database without an owner, or under 18', async () => {
    const user = await guest()
    const slug = await create(user)
    await expect(db.spirit.update({ where: { slug }, data: { ownerId: null } })).rejects.toThrow()
    await expect(db.spirit.update({ where: { slug }, data: { age: 17 } })).rejects.toThrow()
  })
})

describe('the bus', () => {
  const DAY = 24 * 3_600_000
  const settled = async (days: number, change: object = {}) => {
    const { id } = await guest()
    return db.user.update({ where: { id }, data: { tasteAt: new Date(), vibes: ['gaming', 'space'], createdAt: new Date(Date.now() - days * DAY), ...change } })
  }
  it('brings someone after a day, with something in common', async () => {
    const user = await settled(2)
    const slug = (await bookArrival(user))!
    // A surprise until they are here.
    expect(await getPeople(user)).toMatchObject({ people: [], making: [] })
    await make(slug)
    const [person] = (await getPeople(user)).people
    expect(person).toMatchObject({ slug, origin: 'ARRIVAL' })
    expect(person.vibes).toEqual(expect.arrayContaining(['gaming', 'space']))
    expect(person.age).toBeGreaterThanOrEqual(18)
  })
  it('comes once, and not again for three days', async () => {
    const user = await settled(2)
    expect((await Promise.all([bookArrival(user), bookArrival(user)])).filter(Boolean)).toHaveLength(1)
    expect(await bookArrival(user)).toBeNull()
    expect(await bookArrival(user, new Date(Date.now() + 2 * DAY))).toBeNull()
    expect(await bookArrival(user, new Date(Date.now() + 4 * DAY))).not.toBeNull()
    // Two are waiting to be met.
    expect(await bookArrival(user, new Date(Date.now() + 9 * DAY))).toBeNull()
  })
  it('does not come on the first day, before onboarding, or without AI', async () => {
    expect(await bookArrival(await settled(0))).toBeNull()
    expect(await bookArrival(await settled(5, { tasteAt: null }))).toBeNull()
    vi.stubEnv('SNAP_IMAGE_MODELS', '')
    expect(await bookArrival(await settled(5))).toBeNull()
  })
  it('forgets someone who never made it', async () => {
    up = false
    const user = await settled(2)
    await make((await bookArrival(user))!)
    expect(await db.spirit.count({ where: { ownerId: user.id } })).toBe(0)
  })
})
