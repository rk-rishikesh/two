import 'server-only'
import { db } from '@/lib/db'
import { grow } from '@/lib/friends'
import type { User } from '@/lib/generated/prisma/client'
import { ApiError } from '@/lib/http'
import { balanceOf } from '@/lib/pricing'
import type { VaultDto } from '@/lib/types'

/** Saving pins a line for good: it shows in the vault, and the Spirit remembers it. */
export async function setLore(user: User, messageId: string, saved: boolean): Promise<{ saved: boolean }> {
  return db.$transaction(async (tx) => {
    const now = new Date()
    const message = await tx.message.findFirst({
      where: { id: messageId, kind: { in: ['TEXT', 'VOICE'] }, match: { userId: user.id } },
      include: { match: { include: { spirit: { select: { format: true } } } } },
    })
    if (!message) throw new ApiError(404, 'message_gone', 'That message is gone.')

    await tx.message.update({
      where: { id: message.id },
      data: saved ? { savedAt: message.savedAt ?? now } : { savedAt: null },
    })
    if (saved) {
      await tx.vaultItem.createMany({
        data: [{ userId: user.id, spiritId: message.match.spiritId, kind: 'LORE', messageId: message.id }],
        skipDuplicates: true,
      })
      // Locks it first, so a message sent at the same moment is not counted over.
      const match = await tx.match.update({ where: { id: message.matchId }, data: { closeness: { increment: 0 } } })
      await grow(tx, match, user, ['lore'], now)
    } else {
      await tx.vaultItem.deleteMany({ where: { userId: user.id, messageId: message.id } })
    }
    return { saved }
  })
}

export async function getVault(user: User): Promise<VaultDto> {
  const items = await db.vaultItem.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 300,
    include: { spirit: { select: { slug: true } }, snap: true, message: true },
  })
  return {
    credits: balanceOf(user.credits),
    snaps: items.flatMap(({ id, kind, spirit, snap, createdAt }) =>
      kind === 'SNAP' && snap?.status === 'READY'
        ? [{ id, slug: spirit.slug, caption: snap.caption, mediaUrl: `/api/snap/${snap.id}/media`, savedAt: createdAt.toISOString() }]
        : [],
    ),
    lore: items.flatMap(({ id, kind, spirit, message, createdAt }) =>
      kind === 'LORE' && message?.text
        ? [
            {
              id,
              messageId: message.id,
              slug: spirit.slug,
              role: message.role === 'USER' ? ('user' as const) : ('spirit' as const),
              text: message.text,
              savedAt: createdAt.toISOString(),
            },
          ]
        : [],
    ),
  }
}
