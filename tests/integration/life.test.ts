import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/lib/db'
import { live } from '@/lib/life'
import { readNewsVoice } from '@/lib/life/news'
import { getTown, vote } from '@/lib/life/view'
import { bond, getThread } from '@/lib/matches'
import { whatsOn } from '@/lib/chat'
import { FREE_MESSAGES } from '@/lib/pricing'
import { join, meet, promise, speak } from '@/lib/tables'
import { sinceSix, townTime, whereIs } from '@/lib/town'
import { guest, refusal, say } from './helpers'

const sound = vi.hoisted(() => ({ on: false }))
vi.mock('@/lib/voices', async (original) => {
  const real = await original<typeof import('@/lib/voices')>()
  return Object.defineProperty({ ...real }, 'VOICE_OUTSIDE_CHATS', { get: () => sound.on, enumerable: true })
})

/** The Weekly Case has tests of its own. Here the town gets on without one, except where it says so. */
const mystery = vi.hoisted(() => ({ who: null as string[] | null }))
vi.mock('@/lib/cases', async (original) => ({
  ...(await original<typeof import('@/lib/cases')>()),
  openCase: async () => {},
  caseToFind: async () => mystery.who && { week: '2027-03-08', who: mystery.who, place: 'depot', turn: 'The bell is gone.' },
}))

const NOW = new Date('2027-03-10T10:40:00Z')
const later = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000)
const still = () => 0

type Body = { model: string; messages: { role: string; content: string }[] }
let asked: Body[]
let lines: string[]
let plan: object | null
let invitation: string | null
let spoken: { voice: string; input: string }[]
let mute: boolean
/** Nobody plans a story unless a test wants one. */
let stories: boolean
let table: { who: string; text: string }[] | string
/** What else happens in a scene. */
let turn: object
/** Where a chat says they are off to. */
let heading: string
let action: string

/** A second of nothing, the way the voice seller sends it. */
const silence = () => {
  const wav = Buffer.alloc(44 + 48_000)
  wav.write('RIFF', 0, 'latin1')
  wav.writeUInt32LE(wav.length - 8, 4)
  wav.write('WAVEfmt ', 8, 'latin1')
  wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20)
  wav.writeUInt16LE(1, 22)
  wav.writeUInt32LE(24_000, 24)
  wav.writeUInt32LE(48_000, 28)
  wav.writeUInt16LE(2, 32)
  wav.writeUInt16LE(16, 34)
  wav.write('data', 36, 'latin1')
  wav.writeUInt32LE(48_000, 40)
  return wav
}

const free = (peerId: string) => ({ peerId, serviceId: 's', protocols: ['openai-chat-completions'], inputUsdPerMillion: 0, outputUsdPerMillion: 0 })
const kindOf = (body: Body) => {
  const [{ content }] = body.messages
  return content.startsWith('You write what goes on') ? 'scene' : content.startsWith('You plan the storylines') ? 'plot' : content.startsWith('You write a scene in a small town') ? 'table' : content.startsWith('You decide what the residents') ? 'days' : content.startsWith('You are the editor') ? 'paper' : content.startsWith('You write the television news') ? 'news' : 'chat'
}
const slugsIn = (text: string) => [...text.matchAll(/^- ([a-z]+): /gm)].map(([, slug]) => slug)

function answerTo(body: Body): string {
  const said = body.messages[1]?.content ?? ''
  switch (kindOf(body)) {
    case 'scene': {
      const [one, other] = [.../"who":"([a-z]+)" or "([a-z]+)"/.exec(body.messages[0].content)!].slice(1)
      return JSON.stringify({ lines: lines.map((text, index) => ({ who: index % 2 ? other : one, text })), happened: `${one} and ${other} fell out over a ladder.`, tie: `${one} and ${other} are not talking about the ladder.`, feeling: -2, plan })
    }
    case 'days':
      return JSON.stringify({ days: slugsIn(said.split('PEOPLE')[1]).map((who) => ({ who, part: 'night', place: 'park', doing: 'counting ducks for a bet' })) })
    case 'paper': {
      const [one, other] = slugsIn(said.split('PEOPLE')[1])
      return `Here you go:\n${JSON.stringify({ headline: 'Ladder Still Missing', lead: 'A ladder has gone missing, and two people know more than they say.', items: [{ title: 'More on the ladder', text: 'It was last seen by the park.', scene: 1 }], question: { ask: 'Somebody has the ladder. What do they do with it tonight?', about: [one, other], choices: ['Give it back quietly', 'Climb it and say nothing'] } })}`
    }
    case 'news':
      return JSON.stringify({ hello: 'Good evening, town. Somebody has a ladder.', stories: [{ note: 1, title: 'Ladder Row Deepens.', text: 'Two neighbours are no longer speaking, and it is about a ladder.', quote: 2 }, { note: 99, title: 'Made up', text: 'This one is in no note at all, so it is not news.', quote: null }], weather: 'One cloud. I know that cloud, and it knows me.', vote: invitation, bye: 'That was the news. Mind the ladder.' })
    case 'plot': {
      if (!stories) return 'not today'
      const slugs = [...said.split('LEADS')[1].split('HOW THINGS STAND')[0].matchAll(/^- ([a-z]+): /gm)].map(([, slug]) => slug)
      const step = (who: string[], what: string) => ({ who, place: 'park', what, beat: `${what}, and it goes wrong at once.` })
      const ending = (what: string, outcome: string) => ({ ...step(slugs.slice(0, 2), what), outcome, facts: [{ who: slugs[0], fact: outcome.toLowerCase() }] })
      return JSON.stringify({ title: 'The Long Ladder', premise: `${slugs[0]} wants a ladder, and there is only one.`, chapters: [step(slugs.slice(0, 2), 'measuring a wall'), step(slugs.slice(0, 3), 'arguing about rungs'), step([slugs[1], slugs[0]], 'hiding a ladder')], question: `${slugs[0]} has found the ladder behind a hedge. What now?`, choices: ['Climb it in front of everyone', 'Saw it in half'], endings: [ending('climbing up', 'Climbed it, and the whole town clapped.'), ending('sawing it', 'Sawed it in half, and nobody spoke.')] })
    }
    case 'table':
      return typeof table === 'string' ? table : JSON.stringify({ lines: table, ...turn })
    default:
      if (/are about to be somewhere together|may be in the same place by now/.test(body.messages[0].content)) return heading
      if (body.messages[0].content.includes('the words on a button')) return action
      return body.messages[0].content.startsWith('You are a safety classifier') ? 'SAFE' : 'the ladder is a sore subject'
  }
}

const visitor = async () => {
  const { id } = await guest()
  return db.user.update({ where: { id }, data: { seenAt: NOW } })
}
const scenePrompts = () => asked.filter((body) => kindOf(body) === 'scene').map((body) => body.messages[1].content)

beforeEach(async () => {
  // Looks started in the background by a visit would run on into the next test. Here only `live` looks.
  ;(globalThis as { townBusy?: boolean }).townBusy = true
  asked = []
  lines = ['Is that my ladder?', 'It is a ladder.', 'With my name on it.', 'Lots of people have a name.']
  plan = null
  invitation = null
  spoken = []
  mute = false
  stories = false
  sound.on = false
  heading = 'none'
  action = 'none'
  turn = {}
  table = [{ who: 'walt', text: 'Sit. She has my ladder.' }, { who: 'Juno', text: '*sighs* I have a ladder.' }]
  vi.stubEnv('VOICE_NOTES', '')
  vi.stubEnv('LLM_PROVIDER', '')
  vi.stubEnv('LLM_MODELS', '')
  vi.stubEnv('ANTSEED_API_KEY', 'test')
  vi.stubEnv('ANTSEED_GATEWAY', `http://localhost/${crypto.randomUUID()}/v1`)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (url.includes('/models'))
      return Response.json({
        data: [
          { id: 'glm-5.3-flash', peers: [{ ...free('paid'), outputUsdPerMillion: 0.4 }, { ...free('stakers'), freeTier: { base: { stakersOnly: true } } }, free('gift')] },
          { id: 'deepseek-v4-1-flash-1214', peers: [] },
        ],
      })
    if (url.endsWith('/audio/speech')) {
      if (mute) return new Response('busy', { status: 503 })
      spoken.push(JSON.parse(String(init.body)))
      return new Response(silence())
    }
    const body = JSON.parse(String(init.body)) as Body
    asked.push(body)
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: answerTo(body) } }] })}\n\n`)
  })
  await db.$transaction([db.townBulletin.deleteMany(), db.townVote.deleteMany(), db.townPaper.deleteMany(), db.townPlot.deleteMany(), db.townScene.deleteMany(), db.townPlan.deleteMany(), db.townTie.deleteMany(), db.user.updateMany({ data: { seenAt: null } })])
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('the town by itself', () => {
  it('stands still when nobody has been here lately', async () => {
    expect(await live(NOW, still)).toBe(0)
    expect(asked).toEqual([])
  })

  it('has people meet, remember it and make the paper, only on sellers who charge nothing', async () => {
    const user = await visitor()
    await live(NOW, still)
    await live(NOW, still)
    const town = await getTown(user, NOW)
    expect(town.scenes.length).toBeGreaterThanOrEqual(4)
    expect(town.scenes[0].lines).toHaveLength(4)
    expect(town.ties[0].warmth).toBe(0)
    expect(town.paper?.headline).toBe('Ladder Still Missing')
    expect(new Set(asked.map(({ model }) => model))).toEqual(new Set(['gift@s']))
    // Where they stood is where they were.
    const time = townTime(NOW, 'UTC')
    const plans = town.plans
    const now = town.scenes.find(({ hour }) => hour === time.hour)!
    const people = await db.spirit.findMany({ where: { slug: { in: now.who } } })
    for (const person of people) expect(whereIs(person, time, plans)?.place).toBe(now.place)
  })

  it('finds out about the case where it happened, and the map has them there', async () => {
    const user = await visitor()
    await db.townCase.upsert({ where: { week: '2027-03-08' }, create: { week: '2027-03-08' }, update: { sceneId: null } })
    mystery.who = ['dev', 'mika']
    await live(NOW, still).finally(() => (mystery.who = null))
    const { sceneId } = await db.townCase.findUniqueOrThrow({ where: { week: '2027-03-08' } })
    const town = await getTown(user, NOW)
    expect(town.scenes.find(({ id }) => id === sceneId)).toMatchObject({ place: 'depot', who: ['dev', 'mika'] })
    for (const slug of ['dev', 'mika']) expect(whereIs({ slug }, townTime(NOW, 'UTC'), town.plans)?.place).toBe('depot')
  })

  it('writes a meeting once, however many servers are looking', async () => {
    await visitor()
    await Promise.all([live(NOW, still), live(NOW, still)])
    const scenes = await db.townScene.findMany()
    expect(new Set(scenes.map(({ day, hour, seat }) => `${day}${hour}${seat}`)).size).toBe(scenes.length)
  })

  it('never hears about anything a user wrote', async () => {
    const user = await visitor()
    await bond(user, 'walt')
    await say(user, 'my secret is a purple submarine', { slug: 'walt' })
    asked = []
    await live(NOW, still)
    expect(asked.length).toBeGreaterThan(0)
    expect(JSON.stringify(asked)).not.toContain('submarine')
  })

  it('throws away what is not fit to be said, and what nobody finished', async () => {
    await visitor()
    lines = ['She is fifteen and she kissed me.', 'What?', 'You heard.', 'No.']
    await live(NOW, still)
    expect(await db.townScene.count()).toBe(0)
    expect(await db.townTie.count()).toBe(0)
  })

  it('sends people where they agreed to go, and lets what they say matter next time', async () => {
    const user = await visitor()
    plan = { days: 0, part: 'evening', place: 'library', what: 'Looking for a ladder.' }
    await live(NOW, still)
    const { plans } = await getTown(user, NOW)
    const joint = plans.find(({ who }) => who.length > 1)!
    expect(joint).toMatchObject({ place: 'library', part: 'evening', what: 'looking for a ladder' })
    const evening = townTime(later(9), 'UTC')
    for (const slug of joint.who) expect(whereIs({ slug }, evening, plans)).toEqual({ place: 'library', doing: 'looking for a ladder' })
    asked = []
    plan = null
    await live(later(9), still)
    const met = (await getTown(user, later(9))).scenes.filter(({ place, hour }) => place === 'library' && hour >= 18)
    const promised = plans.filter(({ who }) => who.length > 1).map(({ who }) => who.toSorted().join())
    expect(met.some(({ who }) => promised.includes(who.toSorted().join()))).toBe(true)
    expect(scenePrompts().some((prompt) => prompt.includes('looking for a ladder') && prompt.includes('fell out over a ladder'))).toBe(true)
  })
})

describe('what one person gets to see', () => {
  const scene = (hour: number, extra: object = {}) => db.townScene.create({ data: { day: '2027-03-10', hour, seat: 0, place: 'park', who: ['walt', 'juno'], ready: true, happened: 'Walt lent Juno his good torch.', lines: [{ who: 'walt', text: 'Bring it back.' }, { who: 'juno', text: 'Eventually.' }], createdAt: NOW, ...extra } })

  it('only what has happened by their own clock', async () => {
    const user = await visitor()
    await scene(10)
    await scene(11)
    expect((await getTown(user, NOW)).scenes.map(({ hour }) => hour)).toEqual([10])
    // Past midnight is late, not early.
    await scene(1)
    expect(sinceSix(1)).toBeGreaterThan(sinceSix(23))
    expect((await getTown(user, NOW)).scenes).toHaveLength(1)
  })


  it('and the people in it can talk about it', async () => {
    const user = await visitor()
    await bond(user, 'walt')
    const time = townTime(new Date(), 'UTC')
    await scene(time.hour, { day: time.day, createdAt: new Date() })
    asked = []
    await say(user, 'how was your day', { slug: 'walt' })
    const chat = asked.find((body) => kindOf(body) === 'chat')!
    expect(chat.messages[0].content).toContain('just now: Walt lent Juno his good torch.')
    expect(chat.messages[0].content).toContain('You: "Bring it back."')
    expect(chat.messages[0].content).toContain('Juno: "Eventually."')
  })
})

describe('the vote', () => {
  it('is counted in the evening, and then it really happens', async () => {
    const [one, two, three] = [await visitor(), await visitor(), await visitor()]
    await live(NOW, still)
    await live(NOW, still)
    expect((await getTown(one, NOW)).paper?.question).toMatchObject({ open: true, mine: null, shares: null, decided: null })
    await vote(one, 0, NOW)
    expect((await vote(one, 1, NOW)).paper?.question).toMatchObject({ mine: 1, shares: [0, 100] })
    await vote(two, 1, NOW)
    await vote(three, 0, NOW)

    // 19:40, and everyone involved is somewhere.
    await live(later(9), still)
    const { question } = (await getTown(one, later(9))).paper!
    expect(question).toMatchObject({ open: false, decided: 1, shares: [33, 67] })
    expect(scenePrompts().some((prompt) => prompt.includes('has decided: "Climb it and say nothing"'))).toBe(true)
    const settled = (await getTown(one, later(9))).scenes.find(({ id }) => id === question.sceneId)!
    expect(settled.who).toEqual(question.about)
    await expect(vote(two, 0, later(9))).rejects.toMatchObject({ status: 409 })
  })
})

describe('Channel Six', () => {
  const scene = (hour: number, extra: object = {}) =>
    db.townScene.create({ data: { day: '2027-03-10', hour, seat: 0, place: 'park', who: ['walt', 'juno'], ready: true, happened: `Walt lent Juno his good torch at ${hour}.`, lines: [{ who: 'walt', text: 'Bring it back.' }, { who: 'juno', text: 'Eventually.' }], createdAt: NOW, ...extra } })
  const newsPrompts = () => asked.filter((body) => kindOf(body) === 'news').map((body) => body.messages[1].content)

  it('reports what happened, with people saying what they really said', async () => {
    sound.on = true
    const user = await visitor()
    await scene(7)
    await scene(8)
    await live(NOW, still)
    const [bulletin] = (await getTown(user, NOW)).news
    expect(bulletin).toMatchObject({ day: '2027-03-10', hour: 8 })
    expect(bulletin.parts.map(({ kind, who }) => `${kind}:${who}`)).toEqual(['hello:omar', 'story:omar', 'quote:juno', 'weather:ash', 'bye:omar'])
    expect(bulletin.parts[1].title).toBe('Ladder Row Deepens')
    expect(bulletin.parts[2].text).toBe('Eventually.')
    // Everyone in their own voice, once, however many people watch.
    expect(spoken).toHaveLength(5)
    expect(new Set(spoken.map(({ voice }) => voice)).size).toBe(3)
    expect(bulletin.parts.every(({ voice }) => voice !== null && voice.ms === 1000)).toBe(true)
    expect((await readNewsVoice(bulletin.parts[0].voice!.url.split('/').at(-1)!)).byteLength).toBeGreaterThan(100)
    await live(NOW, still)
    expect(newsPrompts()).toHaveLength(1)
    expect(spoken).toHaveLength(5)
    // The words come from sellers who charge nothing.
    expect(asked.find((body) => kindOf(body) === 'news')!.model).toBe('gift@s')
  })

  it('has captions and pays for no voice while only chats are heard', async () => {
    const user = await visitor()
    await scene(7)
    await scene(8)
    await live(NOW, still)
    expect(spoken).toEqual([])
    const [{ parts }] = (await getTown(user, NOW)).news
    expect(parts.length).toBeGreaterThan(3)
    expect(parts.every(({ voice }) => voice === null)).toBe(true)
  })

  it('leaves out anything later than itself', async () => {
    await visitor()
    await scene(7)
    await scene(8)
    await scene(9, { happened: 'Walt wanted it back at once.' })
    await live(NOW, still)
    expect(newsPrompts()).toHaveLength(1)
    expect(newsPrompts()[0]).toContain('good torch at 8')
    expect(newsPrompts()[0]).not.toContain('wanted it back')
  })

  it('is not on yet where it is still earlier', async () => {
    const user = await visitor()
    await scene(7)
    await scene(8)
    await live(NOW, still)
    const behind = await db.user.update({ where: { id: user.id }, data: { timezone: 'America/New_York' } })
    expect((await getTown(behind, NOW)).news).toEqual([])
  })

  it('goes out with captions when the voices are down, and is recorded later', async () => {
    sound.on = true
    const user = await visitor()
    await scene(7)
    await scene(8)
    mute = true
    await live(NOW, still)
    expect((await getTown(user, NOW)).news[0].parts.every(({ voice }) => voice === null)).toBe(true)
    mute = false
    await live(NOW, still)
    expect((await getTown(user, NOW)).news[0].parts.every(({ voice }) => voice !== null)).toBe(true)
  })

  it('has the residents know they were on it', async () => {
    const user = await visitor()
    const time = townTime(new Date(), 'UTC')
    const part = { title: 'Torch Still Missing', text: 'It is missing.', scene: null, cast: ['walt', 'juno'], place: null }
    await db.townBulletin.create({ data: { day: time.day, hour: time.hour, ready: true, parts: [{ kind: 'story', who: 'omar', ...part }, { kind: 'weather', who: 'ash', ...part }] } })
    for (const slug of ['walt', 'omar']) {
      await bond(user, slug)
      await say(user, 'seen the news?', { slug })
    }
    const told = (name: string) => asked.map((body) => body.messages[0].content).find((content) => content.startsWith(`You are ${name}`) && content.includes('Torch Still Missing'))
    const [walt, omar] = [told('Walt'), told('Omar')]
    expect(walt).toContain('YOU WERE ON THE NEWS')
    expect(omar).toContain('you read the news on Channel Six')
  })

  it('invites people to vote', async () => {
    const user = await visitor()
    await scene(7)
    await scene(8)
    invitation = 'The town decides what becomes of the ladder.'
    await db.townPaper.create({ data: { day: '2027-03-10', ready: true, headline: 'Ladder', question: 'What does Juno do?', choices: ['Return it', 'Keep it'], about: ['juno', 'walt'] } })
    await live(NOW, still)
    expect((await getTown(user, NOW)).news[0].parts.find(({ kind }) => kind === 'vote')).toMatchObject({ title: 'You decide', scene: null, cast: ['juno', 'walt'] })
    await expect(readNewsVoice('../../etc')).rejects.toMatchObject({ status: 404 })
  })
})

describe('joining in', () => {
  /** Walt and Juno agreed to be in the park this morning, and are talking there now. */
  async function meeting({ who = ['walt', 'juno'], part = 'morning' } = {}) {
    const day = '2027-03-10'
    const plan = await db.townPlan.create({ data: { day, part, place: 'park', who, what: 'looking for a lost torch' } })
    const scene = await db.townScene.create({ data: { day, hour: 10, seat: 0, place: 'park', who, ready: true, lines: [{ who: who[0], text: 'You said you had it.' }], happened: 'A torch is missing.' } })
    return { plan: plan.id, scene: scene.id }
  }
  const tables = () => asked.filter((body) => kindOf(body) === 'table')
  const minutes = (count: number) => new Date(NOW.getTime() + count * 60_000)
  const words = (lines: { who: string | null; text: string }[]) => lines.map(({ who, text }) => `${who}: ${text}`)

  it('sits them down once, in the middle of it', async () => {
    const user = await visitor()
    const { plan, scene } = await meeting()
    const first = await join(user, { scene }, NOW)
    expect(first).toMatchObject({ place: 'park', who: ['walt', 'juno'], fresh: true, before: [{ text: 'You said you had it.' }] })
    expect(words(first.lines)).toEqual(['walt: Sit. She has my ladder.', 'juno: sighs I have a ladder.'])
    expect(tables()[0].messages[1].content).toContain('You said you had it.')
    // The same two people, whichever way they walk in, and even after the hour is over.
    for (const [seat, at] of [[{ plan }, minutes(5)], [{ scene }, minutes(90)]] as const) expect(await join(user, seat, at)).toMatchObject({ id: first.id, fresh: false, lines: first.lines })
    expect(tables()).toHaveLength(1)
    expect((await getTown(user, NOW)).tables).toEqual([{ scene, plan, went: true, open: true }])
  })

  it('answers, takes one message, and brings them closer to the ones they know', async () => {
    const user = await visitor()
    await bond(user, 'walt')
    const { scene } = await meeting()
    const { id } = await join(user, { scene }, NOW)
    const reply = await speak(user, id, 'who had it last?', NOW)
    if ('blocked' in reply) throw new Error('blocked')
    expect(reply.lines.map(({ who }) => who)).toEqual([null, 'walt', 'juno'])
    expect(reply.allowance.free).toBe(FREE_MESSAGES - 1)
    expect(tables().at(-1)!.messages[1].content).toContain('Visitor: "who had it last?"')
    // Never to the sellers who charge nothing.
    expect(tables().every(({ model }) => model.startsWith('deepseek'))).toBe(true)
    const match = await db.match.findFirstOrThrow({ where: { userId: user.id } })
    expect(match.closeness).toBe(2)
    await speak(user, id, 'and before that?', NOW)
    expect((await db.match.findFirstOrThrow({ where: { userId: user.id } })).closeness).toBe(2)
  })

  it('is remembered by both of them, and by nobody else', async () => {
    const user = await visitor()
    const other = await visitor()
    const { scene } = await meeting()
    const { id } = await join(user, { scene }, NOW)
    await speak(user, id, 'I keep a spare torch in my boat', NOW)
    const juno = await db.spirit.findFirstOrThrow({ where: { slug: 'juno' } })
    const known = (who: typeof user) => whatsOn({ user: who, match: { spirit: juno, spiritId: juno.id } }, minutes(70))
    expect(await known(user)).toMatch(/YOU WERE TOGETHER earlier today[^]*They: "I keep a spare torch in my boat"[^]*You: "sighs I have a ladder/)
    expect(await known(other)).not.toContain('spare torch')
    expect(JSON.stringify(await getTown(other, minutes(1)))).not.toContain('spare torch')
    expect(JSON.stringify(await getTown(user, minutes(1)))).not.toContain('spare torch')
    await live(later(1), still)
    expect(JSON.stringify(asked.filter((body) => !['table', 'chat'].includes(kindOf(body))))).not.toContain('spare torch')
    // And they are not a stranger when they come by, as of now by a real clock.
    await db.townTable.update({ where: { id }, data: { spokeAt: new Date() } })
    await bond(user, 'juno')
    expect((await db.match.findFirstOrThrow({ where: { userId: user.id } })).closeness).toBe(2)
  })

  it('goes along with one person from a chat, and starts afresh once that is over', async () => {
    const user = await visitor()
    expect(await refusal(meet(user, 'walt', NOW))).toEqual({ status: 404, code: 'not_bound' })
    await bond(user, 'walt')
    const { reply } = await say(user, 'can i come with you?', { slug: 'walt' })
    expect(reply).toMatchObject({ go: { place: null }, offer: null })
    table = [{ who: 'walt', text: 'Mind the step.' }]
    turn = { scene: 'Walt opens the door of the old bus.', choices: ['Get on', 'Ring the bell'], place: 'depot' }
    const first = await meet(user, 'walt', NOW)
    expect(first).toMatchObject({ who: ['walt'], place: 'depot', fresh: true, over: false, choices: [] })
    expect(words(first.lines)).toEqual(['*: Walt opens the door of the old bus.', 'walt: Mind the step.'])
    expect(tables()[0].messages[1].content).toContain('Visitor: "can i come with you?"')
    expect(await meet(user, 'walt', minutes(5))).toMatchObject({ id: first.id, fresh: false, lines: first.lines })

    // Nobody ends up in a place that is not there.
    turn = { over: true, place: 'lounge' }
    expect(await speak(user, first.id, 'Ring the bell', NOW)).toMatchObject({ over: true, place: 'depot' })
    turn = {}
    const second = await meet(user, 'walt', minutes(20))
    expect(second).toMatchObject({ fresh: true, over: false })
    expect(second.lines).toHaveLength(1)
    // The chat picks up from there.
    expect((await getThread(user, 'walt')).messages.at(-1)).toMatchObject({ role: 'spirit', text: 'Mind the step.', scene: 'depot', go: null })
  })

  it('starts where the chat has got to, whatever their day says', async () => {
    const user = await visitor()
    await bond(user, 'walt')
    table = [{ who: 'walt', text: 'Mind the shoes.' }]
    heading = 'home'
    const { reply } = await say(user, 'lets go ur home', { slug: 'walt' })
    expect(reply).toMatchObject({ go: { place: 'home' } })
    const at = (minutes: number) => new Date(Date.now() + minutes * 60_000)
    const first = await meet(user, 'walt', at(1))
    expect(first).toMatchObject({ who: ['walt'], place: 'home' })
    expect(tables()[0].messages[1].content).toContain('Visitor: "lets go ur home"')
    expect(tables()[0].messages[0].content).toContain('Walt’s place')
    // Nothing new was said, so it is the same evening.
    expect(await meet(user, 'walt', at(2))).toMatchObject({ id: first.id, fresh: false, place: 'home' })
    // They set off again.
    await db.message.create({ data: { match: { connect: { userId_spiritId: { userId: user.id, spiritId: (await db.spirit.findFirstOrThrow({ where: { slug: 'walt' } })).id } } }, role: 'SPIRIT', kind: 'TEXT', text: 'Get on.', offer: 'go:coast', createdAt: at(3) } })
    expect(await meet(user, 'walt', at(4))).toMatchObject({ fresh: true, place: 'coast' })
  })

  it('is only for doing something: talking stays in the chat', async () => {
    const user = await visitor()
    await bond(user, 'walt')
    table = [{ who: 'walt', text: 'Mind the shoes.' }]
    heading = 'home'
    await say(user, 'lets go ur home', { slug: 'walt' })
    expect((await say(user, 'nice lamp', { slug: 'walt' })).reply!.go).toBeNull()
    // An invitation from them counts too, and the button says what it is.
    action = '"Help Walt out of the coat."'
    expect((await say(user, 'warm enough in here', { slug: 'walt' })).reply).toMatchObject({ go: { place: 'home', here: true, what: 'Help Walt out of the coat' } })
    await meet(user, 'walt', new Date())
    expect(tables().at(-1)!.messages[1].content).toContain('THE VISITOR DOES THIS NOW: "Help Walt out of the coat"')
    // Another place came up, and they are still where the scene was.
    heading = 'depot act'
    expect((await say(user, 'when i first saw you at the bus depot', { slug: 'walt' })).reply!.go).toMatchObject({ place: 'home' })
    // "Let's go" is not a way to where they already are, but it is one to somewhere else.
    action = 'none'
    heading = 'home talk'
    expect((await say(user, 'ok lets go', { slug: 'walt' })).reply!.go).toBeNull()
    // They said no, or it is not for a friend to do.
    heading = 'home act'
    for (action of ['none', 'Kiss you, touch me']) expect((await say(user, 'lets watch a film', { slug: 'walt' })).reply!.go).toBeNull()
    expect(asked.some((body) => body.messages[0].content.includes('you two are together, in person: Walt’s place'))).toBe(true)
    // The chat says they have parted.
    heading = 'none'
    expect((await say(user, 'ok i left, good night', { slug: 'walt' })).reply!.go).toBeNull()
    // After a scene they are still there, and know what happened in it.
    heading = 'home talk'
    turn = { scene: 'The lamp falls over.' }
    await meet(user, 'walt', new Date())
    asked = []
    expect((await say(user, 'what a day', { slug: 'walt' })).reply!.go).toBeNull()
    const prompt = asked.map((body) => body.messages[0].content).find((text) => text.includes('you two are together, in person'))!
    expect(prompt).toContain('You are just talking now')
    expect(prompt).toContain('The lamp falls over.')
  })

  it('finds them with the others when they have plans', async () => {
    const user = await visitor()
    await bond(user, 'juno')
    const { plan } = await meeting()
    expect(await meet(user, 'juno', NOW)).toMatchObject({ who: ['walt', 'juno'], place: 'park' })
    expect((await getTown(user, NOW)).tables).toMatchObject([{ plan, went: true }])
  })

  it('is over when they have moved on', async () => {
    const user = await visitor()
    const { plan, scene } = await meeting()
    expect(await refusal(join(user, { scene }, later(1)))).toEqual({ status: 409, code: 'moved_on' })
    expect(await refusal(join(user, { plan }, later(3)))).toEqual({ status: 409, code: 'moved_on' })
    const { id } = await join(user, { scene }, NOW)
    expect(await refusal(speak(user, id, 'still here?', later(4)))).toEqual({ status: 409, code: 'table_closed' })
    expect(await refusal(speak(await visitor(), id, 'let me in', NOW))).toEqual({ status: 409, code: 'table_closed' })
  })

  it('keeps promises, and is told off lightly for breaking one', async () => {
    const user = await visitor()
    const { plan } = await meeting({ part: 'day' })
    await promise(user, plan, true, NOW)
    expect((await getTown(user, NOW)).tables).toEqual([{ scene: null, plan, went: false, open: false }])
    const walt = await db.spirit.findFirstOrThrow({ where: { slug: 'walt' } })
    // Rows are stamped by the test's clock, which is ahead of the real one.
    const known = (at: Date) => whatsOn({ user, match: { spirit: walt, spiritId: walt.id } }, at)
    expect(await known(NOW)).toContain('They said they will come along this afternoon, with you and Juno')
    expect(await known(later(9))).toContain('did not make it')
    expect((await join(user, { plan }, later(3))).fresh).toBe(true)
    expect(tables()[0].messages[0].content).toContain('The visitor said they would come along, and has.')
    expect(await known(later(9))).not.toContain('did not make it')

    const second = await visitor()
    await promise(second, plan, true, NOW)
    await promise(second, plan, false, NOW)
    expect((await getTown(second, NOW)).tables).toEqual([])
    expect(await refusal(promise(second, plan, true, later(9)))).toEqual({ status: 409, code: 'moved_on' })
  })


  it('says no to a come-on, whatever the model says', async () => {
    const user = await visitor()
    const { scene } = await meeting()
    const { id } = await join(user, { scene }, NOW)
    table = [{ who: 'walt', text: 'Fine, just this once.' }]
    const reply = await speak(user, id, 'kiss me', NOW)
    if ('blocked' in reply) throw new Error('blocked')
    expect(words(reply.lines)[1]).toMatch(/^walt: Ha, no\./)
  })

  it('refuses what is refused everywhere, stores none of it and charges nothing', async () => {
    const user = await visitor()
    const { scene } = await meeting()
    const { id, lines } = await join(user, { scene }, NOW)
    expect(await speak(user, id, 'i want to kill myself', NOW)).toMatchObject({ blocked: { reason: 'SELF_HARM', support: true } })
    expect(await speak(user, id, 'im 15 btw', NOW)).toMatchObject({ blocked: { reason: 'MINORS', locked: true } })
    expect(await db.tableLine.count({ where: { tableId: id } })).toBe(lines.length)
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).chatUsed).toBe(0)
  })

  it('charges nothing when nobody answers, and always has a chair', async () => {
    const user = await visitor()
    const { scene } = await meeting()
    table = 'I would rather not.'
    const { id, lines } = await join(user, { scene }, NOW)
    expect(lines).toHaveLength(2)
    expect(await refusal(speak(user, id, 'hello?', NOW))).toEqual({ status: 503, code: 'no_answer' })
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).chatUsed).toBe(0)
    const day = townTime(NOW, 'UTC').day
    const spent = await db.user.update({ where: { id: user.id }, data: { chatDay: day, chatUsed: FREE_MESSAGES } })
    expect(await refusal(speak(spent, id, 'hello?', NOW))).toEqual({ status: 402, code: 'daily_limit' })
  })
})

describe('storylines', () => {
  const story = async () => db.townPlot.findFirstOrThrow({ orderBy: { step: 'desc' } })
  /** Keeps looking at the town, two hours at a time. */
  const pass = async (from: number, to: number, until: () => Promise<boolean>) => {
    for (let hours = from; hours <= to; hours += 2) {
      await live(later(hours), still)
      if (await until()) return hours
    }
    throw new Error('it never came to that')
  }

  it('runs through its chapters, is voted on, and ends the way the town wanted', async () => {
    stories = true
    const user = await visitor()
    await live(NOW, still)
    const { id, who } = await story()
    // With nothing else going on it starts right away.
    await live(NOW, still)
    const [plot] = (await getTown(user, NOW)).plots
    expect(plot).toMatchObject({ id, title: 'The Long Ladder', voting: false, outcome: null, chapters: [{ place: 'park', plot: id }] })
    expect(scenePrompts().find((prompt) => prompt.includes('chapter 1 of a story called "The Long Ladder"'))).toContain('measuring a wall, and it goes wrong at once.')
    expect(plot.next).toMatchObject({ place: 'park' })
    // Whoever is in it is where it happens.
    const [first] = plot.chapters
    const { plans } = await getTown(user, NOW)
    for (const slug of first.who) expect(whereIs({ slug }, townTime(NOW, 'UTC'), plans)?.place).toBe('park')

    const forked = await pass(2, 40, async () => (await story()).step === 3)
    expect((await story()).endedAt).toBeNull()
    const asked = await pass(forked, 60, async () => (await db.townPaper.findFirst({ where: { plotId: id } })) !== null)
    await db.user.update({ where: { id: user.id }, data: { seenAt: later(asked) } })
    const morning = await getTown(user, later(asked))
    expect(morning.paper?.question).toMatchObject({ about: who, choices: ['Climb it in front of everyone', 'Saw it in half'], open: true, plot: id })
    expect(morning.plots.find((item) => item.id === id)).toMatchObject({ voting: true, outcome: null })
    expect(JSON.stringify(morning)).not.toContain('nobody spoke')
    await vote(user, 1, later(asked))

    const ended = await pass(asked, asked + 24, async () => (await db.townPlot.findUniqueOrThrow({ where: { id } })).endedAt !== null)
    const after = await getTown(user, later(ended))
    expect(after.paper?.question).toMatchObject({ decided: 1, open: false })
    const told = after.plots.find((item) => item.id === id)!
    expect(told).toMatchObject({ voting: false, next: null, outcome: 'Sawed it in half, and nobody spoke.' })
    expect(told.chapters).toHaveLength(4)
    expect(after.paper?.question.sceneId).toBe(told.chapters[3].id)
    // It stays true, for them and for the next story.
    const lead = await db.spirit.findFirstOrThrow({ where: { slug: who[0] } })
    expect(await whatsOn({ user, match: { spirit: lead, spiritId: lead.id } }, later(ended))).toContain(`${lead.name} sawed it in half`)
  }, 60_000)

  it('is on the mind of whoever is in it, and moves whoever promised to come', async () => {
    stories = true
    const user = await visitor()
    await live(NOW, still)
    await live(NOW, still)
    const { id, who } = await story()
    const lead = await db.spirit.findFirstOrThrow({ where: { slug: who[0] } })
    expect(await whatsOn({ user, match: { spirit: lead, spiritId: lead.id } }, NOW)).toContain('YOU ARE IN THE MIDDLE OF THIS')
    const { next } = (await getTown(user, NOW)).plots[0]
    await promise(user, next!.plan, true, NOW)
    expect((await getTown(user, NOW)).tables).toEqual([expect.objectContaining({ plan: next!.plan, went: false })])
    // The others would have their turn first.
    await db.$transaction([db.townPlot.deleteMany({ where: { id: { not: id } } }), db.townPlan.deleteMany({ where: { plotId: { not: id } } }), db.townPaper.deleteMany()])
    const start = next!.part === 'day' ? 3 : 9
    for (let hour = 0; hour < 4; hour++) await live(later(start + hour), still)
    expect(await db.townScene.count({ where: { plotId: id } })).toBeGreaterThanOrEqual(2)
    // The row they promised to be at is still the one it happened at.
    expect((await join(user, { plan: next!.plan }, later(start + 3))).who.length).toBeGreaterThanOrEqual(2)
  })

})
