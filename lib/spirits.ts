import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'
import { db } from '@/lib/db'
import type { Snap, Spirit } from '@/lib/generated/prisma/client'
import type { Routine } from '@/lib/town'
import type { PublicSpirit } from '@/lib/types'

type Row = Spirit & { snaps: Snap[] }

/** What a browser may know about someone. Never includes prompts. */
export const toPublic = (spirit: Row): PublicSpirit => ({
  slug: spirit.slug,
  name: spirit.name,
  age: spirit.age,
  gender: spirit.gender,
  tagline: spirit.tagline,
  district: spirit.district,
  vibeTags: spirit.vibeTags,
  vibes: spirit.vibes,
  intents: spirit.intents,
  format: spirit.format,
  deck: spirit.deck,
  quickReplies: spirit.quickReplies,
  accent: spirit.accent,
  accentAlt: spirit.accentAlt,
  avatarUrl: spirit.avatarUrl,
  teaserUrl: spirit.teaserSnapUrl,
  caption: spirit.caption,
  voiceLine: spirit.voiceLine,
  voicePitch: spirit.voicePitch,
  voiceRate: spirit.voiceRate,
  voiceUrl: spirit.voiceUrl,
  voiceMs: spirit.voiceMs,
  mapX: spirit.mapX,
  mapY: spirit.mapY,
  stories: spirit.snaps.map((snap) => ({ id: snap.id, url: snap.mediaKey!, caption: snap.caption, durationMs: snap.durationMs })),
  origin: spirit.origin,
  routine: spirit.routine as Routine | null,
  since: spirit.createdAt.toISOString(),
})

/** The public catalogue. Cached, so the first teaser is in the static HTML. */
export async function getSpirits(): Promise<PublicSpirit[]> {
  'use cache'
  cacheLife('minutes')
  cacheTag('spirits')

  const spirits = await db.spirit.findMany({
    where: { active: true, origin: 'TOWN' },
    orderBy: { sortOrder: 'asc' },
    include: { snaps: { where: { kind: 'STORY' }, orderBy: { sortOrder: 'asc' } } },
  })
  return spirits.map(toPublic)
}
