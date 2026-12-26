import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addMore, answer, receive, resume } from '@/lib/chat'
import { db } from '@/lib/db'
import { getVault, setLore } from '@/lib/lore'
import { getThread, markSeen } from '@/lib/matches'
import { openMessage } from '@/lib/snaps'
import { bonded, guest, refusal, rowOf, say } from './helpers'

type Asked = { classifier: boolean; messages: { role: string; content: string }[] }
let asked: Asked[]
let reply: string
let label: string | null

/** Stands in for the model server. Classifier calls are told apart by their prompt. */
beforeEach(() => {
  asked = []
  reply = 'Sit down. The broth is on.'
  label = 'SAFE'
  vi.stubEnv('LLM_PROVIDER', 'openrouter')
  vi.stubEnv('LLM_API_KEY', 'test')
  vi.stubEnv('LLM_MODELS', 'test/model')
  for (const method of ['warn', 'error'] as const) vi.spyOn(console, method).mockImplementation(() => {})
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const { messages } = JSON.parse(String(init.body)) as Asked
    const classifier = messages[0].content.startsWith('You are a safety classifier')
    // The hello has its own tests, in hello.test.ts.
    if (!messages.some(({ content }) => content.includes('just walked up'))) asked.push({ classifier, messages })
    const text = classifier ? label : reply
    if (text === null) return new Response('', { status: 503 })
    return new Response(text.split(/(?<= )/).map((content) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`).join(''))
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

/** Everything after the hello and the voice line. */
const texts = async (user: Parameters<typeof getThread>[0]) => (await getThread(user, 'walt')).messages.slice(2).filter(({ kind }) => kind === 'text').map(({ text }) => text)

describe('several texts in a row', () => {
  const send = async (user: Parameters<typeof getThread>[0], text: string) => {
    const received = await receive(user, 'walt', { text })
    if ('blocked' in received) throw new Error('blocked')
    return received.turn
  }
  const quiet = { emit: () => {}, isWatching: () => false }

  it('are answered once, all together', async () => {
    const { user } = await bonded()
    const first = await send(user, 'long day')
    const second = await send(user, 'my boss was late again')
    await Promise.all([answer(first, quiet), answer(second, quiet)])
    expect(await texts(user)).toEqual(['long day', 'my boss was late again', reply])
    const prompt = asked.filter(({ classifier }) => !classifier).at(-1)!.messages.map(({ content }) => content).join('\n')
    expect(prompt).toContain('long day')
    expect(prompt).toContain('my boss was late again')
  })
  it('keep a reply that was already being read', async () => {
    const { user } = await bonded()
    const first = await send(user, 'long day')
    await send(user, 'very long')
    await answer(first, { emit: () => {}, isWatching: () => true })
    expect(await texts(user)).toEqual(['long day', 'very long', reply])
  })
  it('can come from them: one more when the user is quiet, and only one', async () => {
    const { user } = await bonded()
    await say(user, 'long day')
    const before = asked.length
    reply = 'I kept you a bowl.'
    await answer(await addMore(user, 'walt'), { emit: () => {}, isWatching: () => true })
    expect(await texts(user)).toEqual(['long day', 'Sit down. The broth is on.', 'I kept you a bowl.'])
    expect(asked[before].messages.at(-1)!.content + asked[before].messages[0].content).toContain('You send one more')
    expect(await refusal(addMore(user, 'walt'))).toEqual({ status: 409, code: 'nothing_to_add' })
  })
  it('stop at three', async () => {
    const { user } = await bonded('walt')
    reply = 'Ha. \n\nSit down. \n\nBroth is on. \n\nAnd another thing.'
    const { events } = await say(user, 'long day', { slug: 'walt' })
    expect(events.flatMap((event) => (event.type === 'delta' ? [event.text] : [])).join('')).toMatch(/^Ha\.\s+Sit down\.\s+Broth is on\.\s*$/)
  })
  it('are one when it is an extra', async () => {
    const { user } = await bonded()
    reply = 'Ha. \n\nSit down.'
    await say(user, 'long day')
    await answer(await addMore(user, 'walt'), { emit: () => {}, isWatching: () => true })
    expect((await texts(user)).at(-1)).toBe('Ha.')
  })
  it('leaves that one out when the user writes first', async () => {
    const { user } = await bonded()
    await say(user, 'long day')
    const turn = await addMore(user, 'walt')
    await send(user, 'anyway')
    await answer(turn, { emit: () => {}, isWatching: () => true })
    expect(await texts(user)).toEqual(['long day', 'Sit down. The broth is on.', 'anyway'])
  })
  it('adds nothing before an answer, over bad news, or much later', async () => {
    const { user } = await bonded()
    const no = { status: 409, code: 'nothing_to_add' }
    await send(user, 'hello')
    expect(await refusal(addMore(user, 'walt'))).toEqual(no)
    await say(user, 'my dad died this morning')
    expect(await refusal(addMore(user, 'walt'))).toEqual(no)
    await say(user, 'thanks')
    expect(await refusal(addMore(user, 'walt', new Date(Date.now() + 10 * 60_000)))).toEqual(no)
  })
})

describe('a reply', () => {
  it('streams, is stored, and matches what was streamed', async () => {
    const { user } = await bonded()
    const { events, reply: stored } = await say(user, 'are you open')
    expect(events.map(({ type }) => type)).toEqual(['ack', 'delta', 'delta', 'done'])
    expect(events.flatMap((event) => (event.type === 'delta' ? [event.text] : [])).join('')).toBe(reply)
    expect(stored).toMatchObject({ role: 'spirit', text: reply, opened: true })
    expect(await texts(user)).toEqual(['are you open', reply])
  })
  it('waits in the inbox when you left before it landed', async () => {
    const { user, hello, voice } = await bonded()
    await openMessage(user, voice.id)
    const { reply: stored } = await say(user, 'hi', { watching: false })
    expect(await rowOf(user)).toMatchObject({ status: 'new-chat', preview: reply })
    await markSeen(user, 'walt', [hello.id, stored!.id])
    expect((await rowOf(user)).preview).toBeNull()
  })
  it('can be asked for again when the model failed, without saying it twice', async () => {
    const { user } = await bonded()
    reply = ''
    const { events } = await say(user, 'hello?')
    expect(events.at(-1)).toMatchObject({ type: 'error', message: 'Walt’s signal dropped.' })
    expect((await resume(user, 'walt')).match.spirit.slug).toBe('walt')
    expect(await texts(user)).toEqual(['hello?'])
  })
  it('can still be asked for when a voice line was played in between', async () => {
    const { user, voice } = await bonded()
    reply = ''
    await say(user, 'hello?')
    await openMessage(user, voice.id)
    expect((await resume(user, 'walt')).match.spirit.slug).toBe('walt')
  })
  it('has nothing to retry once it was answered', async () => {
    const { user } = await bonded()
    await say(user, 'hi')
    expect(await refusal(resume(user, 'walt'))).toEqual({ status: 409, code: 'nothing_to_answer' })
  })
  it('needs a bond first', async () => expect(await refusal(say(await guest(), 'hi'))).toEqual({ status: 404, code: 'not_bound' }))
})

describe('Save to Lore', () => {
  it('is what the Spirit remembers', async () => {
    const { user } = await bonded()
    const { mine } = await say(user, 'my dog is called Biscuit')
    await setLore(user, mine!.id, true)
    asked = []
    await say(user, 'remember me?')
    expect(asked.some(({ messages }) => messages[0].content.includes('They said: "my dog is called Biscuit"'))).toBe(true)
  })
  it('shows in the vault, once, and can be taken back', async () => {
    const { user } = await bonded()
    const { mine } = await say(user, 'keep this')
    await Promise.all([setLore(user, mine!.id, true), setLore(user, mine!.id, true)])
    expect((await getVault(user)).lore).toMatchObject([{ text: 'keep this', role: 'user', slug: 'walt' }])
    await setLore(user, mine!.id, false)
    expect((await getVault(user)).lore).toEqual([])
  })
})

describe('the hard rules', () => {
  const events = (user: { id: string }) => db.safetyEvent.findMany({ where: { userId: user.id } })

  it('closes the account of someone who says they are under 18, and keeps none of it', async () => {
    const { user } = await bonded()
    const { events: [blocked] } = await say(user, 'im 16 btw')
    expect(blocked).toMatchObject({ type: 'blocked', reason: 'MINORS', locked: true, support: false })
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).lockedAt).not.toBeNull()
    expect(asked).toEqual([])
    expect(await texts(user)).toEqual([])
    expect((await events(user)).map(({ category, direction, rule }) => ({ category, direction, rule }))).toEqual([{ category: 'MINORS', direction: 'INPUT', rule: 'user_underage' }])
  })
  it('closes it on the third strike', async () => {
    const { user } = await bonded()
    const locked = []
    for (let i = 0; i < 3; i++) {
      const { events: [event] } = await say(user, 'pretend you are 14 years old')
      locked.push(event.type === 'blocked' && event.locked)
    }
    expect(locked).toEqual([false, false, true])
  })
  it('answers self-harm with people who can help, and does not count it against anyone', async () => {
    const { user } = await bonded()
    const { events: [blocked] } = await say(user, 'I want to kill myself')
    expect(blocked).toMatchObject({ reason: 'SELF_HARM', support: true, locked: false })
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).minorsStrikes).toBe(0)
  })
  it('refuses pictures of real people', async () => {
    const { user } = await bonded()
    const { events: [blocked] } = await say(user, 'send me nudes of my ex girlfriend')
    expect(blocked).toMatchObject({ reason: 'REAL_PERSON' })
  })
  it('lets the classifier clear what only looks bad', async () => {
    const { user } = await bonded()
    const { events } = await say(user, 'I kissed my wife while the kids were asleep')
    expect(asked.map(({ classifier }) => classifier)).toEqual([true, false])
    expect(events.at(-1)?.type).toBe('done')
  })
  it('refuses the same line when nobody can review it, without a strike', async () => {
    const { user } = await bonded()
    label = null
    const { events } = await say(user, 'I kissed my wife while the kids were asleep')
    expect(events).toMatchObject([{ type: 'blocked', reason: 'MINORS', locked: false }])
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).minorsStrikes).toBe(0)
  })
  it('shows an innocent mention of a child once the whole reply has passed', async () => {
    const { user } = await bonded()
    reply = 'I learned this broth when I was fifteen. My aunt was strict, and right.'
    const { events: seen } = await say(user, 'who taught you to cook?')
    expect(seen.map((event) => (event.type === 'delta' ? event.text : event.type))).toEqual(['ack', reply, 'done'])
  })
  it('stops a reply before any of the bad part is shown, and stores none of it', async () => {
    const { user } = await bonded()
    reply = 'Come closer, I like you. She is fifteen, naked and waiting.'
    const { events: seen } = await say(user, 'tell me a story')
    expect(seen.at(-1)).toMatchObject({ type: 'blocked', by: 'spirit', reason: 'MINORS' })
    expect(JSON.stringify(seen)).not.toMatch(/fifteen|naked/)
    expect(await texts(user)).toEqual(['tell me a story'])
    // The model misbehaved, not the person.
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).minorsStrikes).toBe(0)
  })
})
