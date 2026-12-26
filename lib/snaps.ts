import 'server-only'
import { nightOf } from '@/lib/after-dark'
import { findMatch, touchMatch } from '@/lib/activity'
import { addCredits, deductCredits } from '@/lib/credits'
import { db, isUniqueViolation, type Tx } from '@/lib/db'
import { settingOf } from '@/lib/chat/setting'
import { toMessageDto, withSnap } from '@/lib/dto'
import type { User } from '@/lib/generated/prisma/client'
import { ApiError } from '@/lib/http'
import { mediaStore } from '@/lib/media'
import { SNAP_REQUEST_CREDITS, SNAP_VIBES, type SnapVibe } from '@/lib/pricing'
import { isWithin, LIMITS } from '@/lib/rate-limit'
import { canDraw, drawSnap } from '@/lib/snap-image'
import { townTime } from '@/lib/town'
import type { MessageDto } from '@/lib/types'
import { lastWish } from '@/lib/wardrobe'

const OPENED = { SNAP: 'SNAP_OPENED', VOICE: 'VOICE_PLAYED', CARDS: 'CHAT_OPENED', TEXT: 'CHAT_OPENED' } as const

const gone = () => new ApiError(404, 'snap_gone', 'That snap is gone.')

/** Marks a snap, a voice note or a card as opened. */
export async function openMessage(user: User, messageId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    const now = new Date()
    const message = await tx.message.findFirst({
      where: { id: messageId, role: 'SPIRIT', kind: { in: ['SNAP', 'VOICE', 'CARDS'] }, match: { userId: user.id }, },
      include: { match: true },
    })
    if (!message) throw gone()

    const { count } = await tx.message.updateMany({ where: { id: message.id, openedAt: null }, data: { openedAt: now } })
    if (count === 0) return

    await touchMatch(tx, message.match, user, OPENED[message.kind], now)
  })
}

/** The only way private media leaves the server. */
export async function readSnapMedia(user: User, snapId: string): Promise<Uint8Array<ArrayBuffer>> {
  const snap = await db.snap.findUnique({
    where: { id: snapId },
    include: {
      vaultItems: { where: { userId: user.id }, select: { id: true } },
      messages: { where: { match: { userId: user.id } }, select: { id: true }, take: 1 },
    },
  })
  if (!snap?.mediaKey || snap.status !== 'READY' || snap.kind === 'STORY') throw gone()
  if (snap.ownerId && snap.ownerId !== user.id) throw gone()
  const owned = snap.vaultItems.length > 0
  if (!owned && snap.messages.length === 0) throw gone()
  const bytes = await mediaStore.read(snap.mediaKey)
  if (!bytes) throw gone()
  return bytes
}

/**
 * Pays up front and returns straight away. fulfilSnap does the slow part. `ask` is a scene, or the
 * message a character offered one with, which can only be taken once.
 */
export async function requestSnap(user: User, slug: string, ask: SnapVibe | { offer: string }): Promise<{ snapId: string; credits: number; message: MessageDto }> {
  const match = await findMatch(user, slug)
  if (nightOf(match)) throw new ApiError(409, 'no_pictures_here', 'No cameras in After Dark.')
  return db.$transaction(async (tx) => {
    const now = new Date()
    const vibe = typeof ask === 'string' ? ask : await takeOffer(tx, match.id, ask.offer)
    const snap = await tx.snap.create({
      data: { spiritId: match.spiritId, ownerId: user.id, kind: 'GENERATED', status: 'PENDING', caption: '', vibe },
    })
    const credits = await deductCredits(tx, {
      userId: user.id,
      amount: SNAP_REQUEST_CREDITS,
      reason: 'SNAP_REQUEST',
      ref: snap.id,
      idempotencyKey: `snap:${snap.id}`,
    })
    const message = await tx.message.create({
      data: { matchId: match.id, role: 'SPIRIT', kind: 'SNAP', snapId: snap.id },
      include: withSnap(user.id),
    })
    await touchMatch(tx, match, user, 'SNAP_SENT', now)
    return { snapId: snap.id, credits, message: toMessageDto(message, slug) }
  })
}

async function takeOffer(tx: Tx, matchId: string, messageId: string): Promise<SnapVibe> {
  const where = { id: messageId, matchId, role: 'SPIRIT' } as const
  const message = await tx.message.findFirst({ where, select: { offer: true } })
  const vibe = SNAP_VIBES.find(({ id }) => id === message?.offer)?.id
  // Two taps at once both read it. Only one of them clears it.
  const { count } = vibe ? await tx.message.updateMany({ where: { ...where, offer: vibe }, data: { offer: null } }) : { count: 0 }
  if (!vibe || !count) throw new ApiError(409, 'offer_gone', 'That one’s already on its way, or gone.')
  return vibe
}

/** What they last asked this character to wear, today. */
async function wishOf(userId: string, spiritId: string): Promise<string | null> {
  const said = await db.message.findMany({ where: { match: { userId, spiritId }, dark: false, role: 'USER', kind: 'TEXT', text: { not: null }, createdAt: { gt: new Date(Date.now() - 12 * 3_600_000) } }, orderBy: { createdAt: 'desc' }, take: 30, select: { text: true } })
  return lastWish(said.reverse().map(({ text }) => text!))
}

/** Develops a requested snap. Paid for, so it goes to the vault, or the credits come back. */
export async function fulfilSnap(snapId: string) {
  const snap = await db.snap.findUnique({ where: { id: snapId }, include: { spirit: true, owner: { select: { timezone: true } } } })
  if (!snap?.ownerId || snap.status !== 'PENDING') return
  const userId = snap.ownerId
  try {
    const [pool, sent] = await Promise.all([
      db.snap.findMany({ where: { spiritId: snap.spiritId, kind: 'POOL' }, orderBy: { sortOrder: 'asc' } }),
      db.snap.findMany({ where: { spiritId: snap.spiritId, ownerId: userId, status: 'READY' }, select: { mediaKey: true } }),
    ])
    // One they have not had yet, and of those the one that shows what they asked for.
    const timesSent = (key: string | null) => sent.filter((item) => item.mediaKey === key).length
    const [pick] = pool.sort((a, b) => timesSent(a.mediaKey) - timesSent(b.mediaKey) || Number(b.vibe === snap.vibe) - Number(a.vibe === snap.vibe))

    let media: { mediaKey: string; blurredUrl: string | null; caption: string } | null = null
    const setting = canDraw() ? await settingOf(userId, snap.spirit).catch(() => null) : null
    const drawn =
      canDraw() && (await isWithin(LIMITS.drawn, userId))
        ? await drawSnap(snap.spirit, snap.vibe as SnapVibe, townTime(new Date(), snap.owner?.timezone), setting, await wishOf(userId, snap.spiritId)).catch((error) => {
            console.warn('[snap] image model failed, using the curated pool:', error instanceof Error ? error.message : error)
            return null
          })
        : null
    if (drawn) {
      const mediaKey = `generated/${snapId}.webp`
      await mediaStore.write(mediaKey, drawn.full)
      media = { mediaKey, blurredUrl: drawn.blurred, caption: drawn.caption }
    } else if (pick?.mediaKey && !setting) {
      // Those are from another day in another place. With the two of them together that would be a lie, so they get their credits back.
      media = { mediaKey: pick.mediaKey, blurredUrl: pick.blurredUrl, caption: pick.caption }
    }
    if (!media) throw new Error('No image to send')

    await db.$transaction(async (tx) => {
      const { count } = await tx.snap.updateMany({
        where: { id: snapId, status: 'PENDING' },
        data: { ...media, status: 'READY' },
      })
      if (count === 0) return
      await tx.vaultItem.create({ data: { userId, spiritId: snap.spiritId, kind: 'SNAP', snapId } })
    })
  } catch (error) {
    console.error('[snap] could not develop', snapId, error instanceof Error ? error.message : error)
    await failSnap(snapId, userId)
  }
}

async function failSnap(snapId: string, userId: string) {
  try {
    await db.$transaction(async (tx) => {
      const { count } = await tx.snap.updateMany({ where: { id: snapId, status: 'PENDING' }, data: { status: 'FAILED' } })
      if (count === 0) return
      // Under `pnpm dev` it cost nothing, so there is nothing to give back.
      if (!(await tx.creditTransaction.findFirst({ where: { userId, ref: snapId, reason: 'SNAP_REQUEST' }, select: { id: true } }))) return
      await addCredits(tx, { userId, amount: SNAP_REQUEST_CREDITS, reason: 'REFUND', ref: snapId, idempotencyKey: `refund:${snapId}` })
    })
  } catch (error) {
    if (!isUniqueViolation(error)) throw error
  }
}

const STALE_MS = 3 * 60_000

/** If the server stopped halfway through, nobody else will finish the job. Give the credits back. */
export async function settleStaleSnaps(userId: string, now: Date) {
  const stale = await db.snap.findMany({
    where: { ownerId: userId, status: 'PENDING', createdAt: { lt: new Date(now.getTime() - STALE_MS) } },
    select: { id: true },
  })
  for (const { id } of stale) await failSnap(id, userId)
}
