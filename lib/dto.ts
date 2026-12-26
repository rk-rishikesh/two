import 'server-only'
import type { Prisma } from '@/lib/generated/prisma/client'
import type { MessageKind } from '@/lib/generated/prisma/enums'
import { SNAP_VIBES } from '@/lib/pricing'
import type { MessageDto, SnapDto } from '@/lib/types'
import { isSpot } from '@/lib/scene'

/** Loads the snap along with whether this user already owns it, and whether there is a recording. */
export const withSnap = (userId: string) =>
  ({ snap: { include: { vaultItems: { where: { userId }, select: { id: true } } } }, voice: { select: { ms: true } } }) satisfies Prisma.MessageInclude

export type MessageRow = Prisma.MessageGetPayload<{ include: ReturnType<typeof withSnap> }>

export function toSnapDto(message: MessageRow, slug: string): SnapDto | null {
  const { snap } = message
  if (!snap) return null
  const owned = snap.vaultItems.length > 0
  const ready = snap.status === 'READY'
  return {
    messageId: message.id,
    snapId: snap.id,
    slug,
    caption: snap.caption,
    durationMs: snap.durationMs,
    status: ready ? 'ready' : snap.status === 'PENDING' ? 'pending' : 'failed',
    mediaUrl: ready ? `/api/snap/${snap.id}/media` : null,
    blurredUrl: snap.blurredUrl,
    opened: message.openedAt !== null,
    saved: owned,
  }
}

export const KINDS = { TEXT: 'text', SNAP: 'snap', VOICE: 'voice', CARDS: 'cards' } as const satisfies Record<MessageKind, MessageDto['kind']>

/** "go" or "go:<place>": they are coming along. "at:<place>" or "at:<place>:<what>": they are there already, and this is what there is to do. */
export const goOf = (offer: string | null) => {
  if (offer !== 'go' && !offer?.startsWith('go:') && !offer?.startsWith('at:')) return null
  const [kind, place, ...what] = offer.split(':')
  return { place: isSpot(place) ? place : null, here: kind === 'at', what: what.join(':') || null }
}

/** "in:<place>": said at the end of a scene there. The two of them still are. */
export const sceneOf = (offer: string | null) => {
  const place = offer?.startsWith('in:') ? offer.slice(3) : null
  return isSpot(place) ? place : null
}

/** Where a line puts them for certain: they set off for it, or a scene played there. "at:" is only a guess, and guesses must not feed on each other. */
export const spotFrom = (offer: string | null) => sceneOf(offer) ?? (offer?.startsWith('go:') ? goOf(offer)!.place : null)

export function toMessageDto(message: MessageRow, slug: string): MessageDto {
  return {
    id: message.id,
    role: message.role === 'USER' ? 'user' : 'spirit',
    kind: KINDS[message.kind],
    text: message.text,
    snap: toSnapDto(message, slug),
    cards: message.cards,
    voice: message.voice && { url: `/api/messages/${message.id}/voice`, ms: message.voice.ms },
    go: goOf(message.offer),
    scene: sceneOf(message.offer),
    offer: SNAP_VIBES.find(({ id }) => id === message.offer)?.id ?? null,
    reaction: message.reaction,
    opened: message.openedAt !== null,
    saved: message.savedAt !== null,
    createdAt: message.createdAt.toISOString(),
  }
}
