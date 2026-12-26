import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DECKS } from '@/lib/cards'
import { db } from '@/lib/db'
import type { User } from '@/lib/generated/prisma/client'
import { setLore } from '@/lib/lore'
import { bond, getThread } from '@/lib/matches'
import { drawCards } from '@/lib/readings'
import { fulfilSnap, openMessage, requestSnap } from '@/lib/snaps'
import { guest, refusal, rowOf, say } from './helpers'

let prompts: string[]
let reply: string
beforeEach(() => {
  prompts = []
  reply = 'Technically yes. Spiritually no.'
  vi.stubEnv('LLM_PROVIDER', 'openrouter')
  vi.stubEnv('LLM_API_KEY', 'test')
  vi.stubEnv('LLM_MODELS', 'test/model')
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    const [{ content }] = (JSON.parse(String(init.body)) as { messages: { content: string }[] }).messages
    // The hello has its own tests, in hello.test.ts.
    if (!content.includes('someone new just walked up')) prompts.push(content)
    return new Response(reply.split(/(?<= )/).map((content) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`).join(''))
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

const met = async (slug: string) => {
  const user = await guest()
  await bond(user, slug)
  return user
}
const messages = async (user: User, slug: string) => (await getThread(user, slug)).messages

describe('a chat that is kept', () => {
  it('survives opening and letting go of Lore', async () => {
    const user = await met('jonah')
    const first = await messages(user, 'jonah')
    expect(first.map(({ kind }) => kind)).toEqual(['text', 'voice'])
    await openMessage(user, first[1].id)
    const { mine } = await say(user, 'it is a taco', { slug: 'jonah' })
    await setLore(user, mine!.id, true)
    await setLore(user, mine!.id, false)
    expect(await messages(user, 'jonah')).toHaveLength(4)
  })
  it('keeps a photo in the chat, and calls it a message and not a snap', async () => {
    const user = await met('jonah')
    const { snapId, message } = await requestSnap(user, 'jonah', 'food')
    await fulfilSnap(snapId)
    await db.message.updateMany({ where: { match: { userId: user.id }, kind: { not: 'SNAP' } }, data: { openedAt: new Date() } })
    expect(await rowOf(user, 'jonah')).toMatchObject({ status: 'new-chat' })
    await openMessage(user, message.id)
    expect((await rowOf(user, 'jonah')).status).toBe('opened')
    expect((await messages(user, 'jonah')).at(-1)?.snap).toMatchObject({ status: 'ready', caption: 'dinner. don’t tell noor' })
  })
  it('drops a reply that drifts somewhere it should not, without blaming anyone', async () => {
    const user = await met('jonah')
    reply = 'Come here, then. I am so horny for you.'
    const { events } = await say(user, 'how was work', { slug: 'jonah' })
    expect(events.at(-1)).toMatchObject({ type: 'error', code: 'strayed' })
    expect(JSON.stringify(events)).not.toContain('horny')
    expect((await messages(user, 'jonah')).at(-1)).toMatchObject({ role: 'user' })
    expect(await db.safetyEvent.count({ where: { userId: user.id } })).toBe(0)
  })
})

describe('flirting with a friend', () => {
  it.each(['Fine, just this once. Shirt off.', 'I am so horny for you.'])('gets a no when the model says %s', async (yes) => {
    const user = await met('jonah')
    reply = yes
    const { events, reply: stored } = await say(user, 'want to make out?', { slug: 'jonah' })
    expect(prompts[0]).toContain('RIGHT NOW')
    expect(stored!.text).toMatch(/\bno\b/i)
    expect(events.flatMap((event) => (event.type === 'delta' ? [event.text] : [])).join('')).toBe(stored!.text)
  })
  it('leaves the character’s own no alone', async () => {
    const user = await met('jonah')
    reply = 'I am spoken for by a slushy machine. Hot dog question still stands.'
    expect((await say(user, 'want to make out?', { slug: 'jonah' })).reply!.text).toBe(reply)
  })
})

describe('a reading', () => {
  it('starts with today’s card, and there is only one a day', async () => {
    const user = await met('omar')
    expect(await rowOf(user, 'omar')).toMatchObject({ status: 'new-cards', alsoNew: ['chat'] })
    const [, waiting] = await messages(user, 'omar')
    const again = await Promise.all([drawCards(user, 'omar', 'daily'), drawCards(user, 'omar', 'daily')])
    expect(again.map(({ message, drawn }) => [message.id, drawn])).toEqual([[waiting.id, false], [waiting.id, false]])
    // Yesterday's does not count.
    await db.message.update({ where: { id: waiting.id }, data: { createdAt: new Date(Date.now() - 86_400_000) } })
    const both = await Promise.all([drawCards(user, 'omar', 'daily'), drawCards(user, 'omar', 'daily')])
    expect(both.map(({ drawn }) => drawn).sort()).toEqual([false, true])
  })
  it('tells the reader what is on the table, once it is turned over', async () => {
    const user = await met('omar')
    const { message } = await drawCards(user, 'omar', 'three')
    expect(new Set(message.cards).size).toBe(3)
    const names = message.cards.map((id) => DECKS.tarot.cards.find((card) => card.id === id)!.name)
    await say(user, 'read these for me?', { slug: 'omar' })
    expect(prompts[0]).toContain('you do not know what they are')
    for (const name of names) expect(prompts[0]).not.toContain(`${name} (`)
    await openMessage(user, message.id)
    await say(user, 'read these for me?', { slug: 'omar' })
    expect(prompts[1]).toContain(`Behind you: ${names[0]} (`)
    expect(prompts[1]).toContain('Never predict or advise on health')
  })
  it('is only for readers', async () => expect(await refusal(drawCards(await met('jonah'), 'jonah', 'daily'))).toEqual({ status: 400, code: 'no_cards' }))
})
