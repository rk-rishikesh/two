import { describe, expect, it, vi } from 'vitest'
import { db } from '@/lib/db'
import { bond, getThread } from '@/lib/matches'
import { getVault } from '@/lib/lore'
import { SNAP_REQUEST_CREDITS, WELCOME_CREDITS } from '@/lib/pricing'
import { fulfilSnap, openMessage, readSnapMedia, requestSnap, settleStaleSnaps } from '@/lib/snaps'
import { bonded, creditsOf, guest, ledgerOf, refusal, rowOf, snapsOf } from './helpers'

const times = <T>(n: number, work: () => Promise<T>) => Promise.all(Array.from({ length: n }, work))

describe('a bond', () => {
  it('says hello and leaves a voice line', async () => {
    const { user } = await bonded()
    expect((await getThread(user, 'walt')).messages.map(({ kind }) => kind)).toEqual(['text', 'voice'])
    expect(await rowOf(user)).toMatchObject({ streak: { count: 1, atRisk: false } })
  })
  it('happens once, however many times you tap', async () => {
    const user = await guest()
    const results = await times(5, () => bond(user, 'bee'))
    expect(results.filter(({ created }) => created)).toHaveLength(1)
    expect((await getThread(user, 'bee')).messages).toHaveLength(2)
  })
  it('needs a Spirit that exists', async () => expect(await refusal(bond(await guest(), 'nobody'))).toEqual({ status: 404, code: 'no_spirit' }))
})

describe('opening', () => {
  it('is refused to anyone else', async () => {
    const { voice } = await bonded()
    expect(await refusal(openMessage(await guest(), voice.id))).toEqual({ status: 404, code: 'snap_gone' })
  })
})

describe('a requested snap', () => {
  it('is paid for up front, then turns up and is kept', async () => {
    const { user } = await bonded()
    const { snapId, credits, message } = await requestSnap(user, 'walt', 'late')
    expect(credits).toBe(WELCOME_CREDITS - SNAP_REQUEST_CREDITS)
    expect(message.snap).toMatchObject({ status: 'pending', mediaUrl: null })
    // Still developing, so the inbox does not announce it.
    expect(await rowOf(user)).not.toMatchObject({ status: 'new-snap' })

    await times(2, () => fulfilSnap(snapId))
    expect((await snapsOf(user)).find((snap) => snap.snapId === snapId)).toMatchObject({ status: 'ready', saved: true })
    expect((await getVault(user)).snaps).toHaveLength(1)
  })
  it('does not repeat itself while there is something new to send', async () => {
    const { user } = await bonded()
    const captions = []
    for (let i = 0; i < 3; i++) {
      const { snapId } = await requestSnap(user, 'walt', 'smile')
      await fulfilSnap(snapId)
      captions.push((await db.snap.findUniqueOrThrow({ where: { id: snapId } })).caption)
    }
    expect(new Set(captions).size).toBe(3)
  })
  it('belongs to one person', async () => {
    const { user } = await bonded()
    const { user: other } = await bonded()
    const { snapId } = await requestSnap(user, 'walt', 'late')
    await fulfilSnap(snapId)
    expect(await refusal(readSnapMedia(other, snapId))).toEqual({ status: 404, code: 'snap_gone' })
    expect(Buffer.from((await readSnapMedia(user, snapId)).subarray(8, 12)).toString()).toBe('WEBP')
  })
  it('gives the credits back, once, when it never develops', async () => {
    const { user } = await bonded()
    const { snapId } = await requestSnap(user, 'walt', 'late')
    await db.snap.update({ where: { id: snapId }, data: { createdAt: new Date(Date.now() - 10 * 60_000) } })
    await times(3, () => settleStaleSnaps(user.id, new Date()))
    expect(await creditsOf(user)).toBe(WELCOME_CREDITS)
    // Whoever was still drawing it finds the job closed.
    await fulfilSnap(snapId)
    expect((await getVault(user)).snaps).toEqual([])
    const ledger = await ledgerOf(user)
    expect(ledger.reduce((sum, { amount }) => sum + amount, 0)).toBe(WELCOME_CREDITS)
  })
  it('gives the credits back when there is no picture to send', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { id: spiritId } = await db.spirit.create({
      data: {
        slug: `bare-${crypto.randomUUID().slice(0, 8)}`, name: 'Bare', age: 40, gender: 'NON_BINARY', tagline: '', district: 'CORNER', accent: '#fff', accentAlt: '#fff', avatarUrl: '', teaserSnapUrl: '',
        caption: '', greeting: '', voiceLine: '', systemPrompt: '', look: '', mapX: 0, mapY: 0,
      },
    })
    const { slug } = await db.spirit.findUniqueOrThrow({ where: { id: spiritId } })
    const user = await guest()
    await bond(user, slug)
    const { snapId } = await requestSnap(user, slug, 'late')
    await fulfilSnap(snapId)
    expect(await creditsOf(user)).toBe(WELCOME_CREDITS)
    expect((await snapsOf(user, slug))[0].status).toBe('failed')
    await db.spirit.delete({ where: { id: spiritId } })
  })
})
