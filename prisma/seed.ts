import { readFileSync } from 'node:fs'
import path from 'node:path'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../lib/generated/prisma/client'
import type { Prisma } from '../lib/generated/prisma/client'
import type { SnapKind } from '../lib/generated/prisma/enums'
import { POOL, sceneFor } from '../lib/snap-scenes'
import { nightfolk } from './nightfolk'
import { seedSpirits, type SeedSpirit } from './spirits'

try {
  process.loadEnvFile('.env')
} catch {
  // Real environment variables only.
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) })

/** Written by `pnpm voices`. */
const voices = JSON.parse(readFileSync(path.join(import.meta.dirname, 'voices.json'), 'utf8')) as Record<string, { line: string; url: string; ms: number }>

type SeedSnap = { kind: SnapKind; sortOrder: number; caption: string; mediaKey: string; durationMs?: number; vibe?: string }

function snapsFor(spirit: SeedSpirit): SeedSnap[] {
  const open = `/media/spirits/${spirit.slug}`
  const hidden = `private/spirits/${spirit.slug}`
  const stories: SeedSnap[] = [
    { kind: 'STORY', sortOrder: 0, caption: spirit.storyCaption, mediaKey: `${open}/story.webp`, durationMs: 5000 },
    { kind: 'STORY', sortOrder: 1, caption: spirit.caption, mediaKey: `${open}/teaser.webp`, durationMs: 5000 },
  ]
  const pool = POOL.map((vibe, index) => ({
    kind: 'POOL' as const,
    sortOrder: index,
    vibe,
    caption: sceneFor(spirit, vibe)!.caption,
    mediaKey: `${hidden}/pool-${index + 1}.webp`,
  }))
  return [...stories, ...pool]
}

/** The seed file keeps snap captions next to the persona. They go to the snap table instead. */
function columnsOf(spirit: (typeof seedSpirits)[number]) {
  const columns: Partial<typeof spirit> = { ...spirit }
  delete columns.slug
  delete columns.storyCaption
  return columns as Omit<typeof spirit, 'slug' | 'storyCaption'>
}

async function main() {
  for (const [sortOrder, spirit] of seedSpirits.entries()) {
    const media = `/media/spirits/${spirit.slug}`
    const { slug } = spirit
    // A line that was rewritten since it was recorded would say one thing and read another.
    const voice = voices[slug]?.line === spirit.voiceLine ? voices[slug] : null
    const data = {
      voiceUrl: voice?.url ?? null,
      voiceMs: voice?.ms ?? null,
      ...columnsOf(spirit),
      dna: spirit.dna,
      routine: spirit.routine as unknown as Prisma.InputJsonValue | undefined,
      sortOrder,
      active: true,
      avatarUrl: `${media}/avatar.webp`,
      teaserSnapUrl: `${media}/teaser.webp`,
    }
    const { id: spiritId } = await db.spirit.upsert({ where: { slug }, create: { slug, ...data }, update: data })

    // Snap ids stay put across reseeds, so messages and vaults that point at them survive.
    for (const snap of snapsFor(spirit)) {
      const existing = await db.snap.findFirst({ where: { spiritId, kind: snap.kind, sortOrder: snap.sortOrder, ownerId: null } })
      if (existing) await db.snap.update({ where: { id: existing.id }, data: snap })
      else await db.snap.create({ data: { spiritId, ...snap } })
    }
    console.log(`seeded ${slug}`)
  }

  for (const [index, person] of nightfolk.entries()) {
    const { slug, ...rest } = person
    const columns: Partial<typeof rest> = { ...rest }
    delete columns.scene
    const media = `/media/spirits/${slug}`
    const data = {
      ...(columns as Omit<typeof rest, 'scene'>),
      origin: 'NIGHT' as const,
      // They have no place on the map. The column wants one.
      district: 'CORNER' as const,
      mapX: 0,
      mapY: 0,
      quickReplies: [],
      sortOrder: 1000 + index,
      active: true,
      avatarUrl: `${media}/avatar.webp`,
      teaserSnapUrl: `${media}/teaser.webp`,
    }
    await db.spirit.upsert({ where: { slug }, create: { slug, ...data }, update: data })
    console.log(`seeded ${slug}`)
  }
}

main()
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
