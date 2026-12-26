import 'server-only'
import { visibleTo } from '@/lib/activity'
import { db, isUniqueViolation } from '@/lib/db'
import type { User } from '@/lib/generated/prisma/client'
import { ApiError } from '@/lib/http'
import { cameraFor, captionFor, imagine, STORY_KINDS, type Imagined } from '@/lib/imagine'
import { aiMode } from '@/lib/llm'
import { plansOn } from '@/lib/life/plans'
import { mediaStore } from '@/lib/media'
import { isWithin, LIMITS } from '@/lib/rate-limit'
import { canDraw, drawPicture } from '@/lib/snap-image'
import { sceneFor } from '@/lib/snap-scenes'
import { PLACES, townTime, whereIs, type PlaceId, type TownTime } from '@/lib/town'
import type { StoriesDto } from '@/lib/types'

/**
 * What people post. A story is made the first time someone looks, once for each part of the day,
 * and is gone a day later. People you have met post one only you can see. Until then you see what
 * the whole town sees, which also keeps the bill from growing with every visitor.
 */
const LIVES_MS = 24 * 3_600_000
/** Longer than a picture ever takes. After this, whoever was making it is gone. */
const STALE_MS = 2 * 60_000
const RETRY_MS = 5 * 60_000
const FRAMES = 3
const TOWN = 'town'

/** Without a writer and an image model there is nothing to make, and the app shows its own pictures. */
export const storiesLive = () => canDraw() && aiMode() === 'live'
const slotOf = (time: TownTime) => `${time.day}:${time.part}`

export async function getStories(user: User, now = new Date()): Promise<StoriesDto> {
  if (!storiesLive()) return { live: false, people: [] }
  const slot = slotOf(townTime(now, user.timezone))
  const [spirits, stories] = await Promise.all([
    db.spirit.findMany({ where: visibleTo(user), select: { id: true, slug: true, district: true, ownerId: true, matches: { where: { userId: user.id }, select: { id: true } } } }),
    db.story.findMany({ where: { scope: { in: [TOWN, user.id] }, createdAt: { gt: new Date(now.getTime() - LIVES_MS) } }, orderBy: { createdAt: 'asc' } }),
  ])
  return {
    live: true,
    people: spirits
      .map((spirit) => {
        const theirs = stories.filter((story) => story.spiritId === spirit.id)
        const ready = theirs.filter((story) => story.status === 'READY')
        // The one made for this person stands in for the one everybody got.
        const frames = ready.filter((story) => story.userId || !ready.some((other) => other.userId && other.slot === story.slot))
        const wanted = theirs.filter((story) => story.slot === slot && (story.scope === user.id) === (spirit.matches.length > 0 || spirit.ownerId !== null))
        return {
          slug: spirit.slug,
          frames: frames.slice(-FRAMES).map((story) => ({
            id: story.id,
            url: `/api/stories/${story.id}/media`,
            caption: story.caption ?? '',
            durationMs: 7000,
            at: story.createdAt.toISOString(),
            place: PLACES[story.place as PlaceId]?.name ?? null,
          })),
          fresh: wanted.some((story) => story.status === 'READY'),
          making: wanted.some((story) => story.status === 'MAKING' && now.getTime() - story.createdAt.getTime() < STALE_MS),
          failed: wanted.some((story) => story.status === 'FAILED'),
        }
      }),
  }
}

/** Claims this part of the day's story, and returns its id if someone still has to make it. */
export async function askForStory(user: User, slug: string, now = new Date()): Promise<string | null> {
  if (!storiesLive()) return null
  const spirit = await db.spirit.findFirst({ where: { slug, ...visibleTo(user) }, include: { matches: { where: { userId: user.id }, select: { id: true } } } })
  if (!spirit) throw new ApiError(404, 'no_spirit', 'That Spirit has left the district.')
  const time = townTime(now, user.timezone)
  const doing = whereIs(spirit, time, await plansOn(time.day))
  if (!doing) return null
  const slot = slotOf(time)

  const claim = async (scope: string) => {
    const existing = await db.story.findUnique({ where: { scope_spiritId_slot: { scope, spiritId: spirit.id, slot } } })
    if (existing) {
      const age = now.getTime() - existing.createdAt.getTime()
      if (existing.status === 'READY' || age < (existing.status === 'MAKING' ? STALE_MS : RETRY_MS)) return { id: null }
      await db.story.deleteMany({ where: { id: existing.id, status: { not: 'READY' } } })
    }
    const mine = scope !== TOWN
    if (!(await isWithin(mine ? LIMITS.story : LIMITS.townStory, scope))) return null
    try {
      const { id } = await db.story.create({ data: { spiritId: spirit.id, userId: mine ? user.id : null, scope, slot, place: doing.place, createdAt: now } })
      return { id }
    } catch (error) {
      if (isUniqueViolation(error)) return { id: null }
      throw error
    }
  }
  void sweep(now).catch((error) => console.warn('[story] sweep', error instanceof Error ? error.message : error))
  const mine = spirit.matches.length || spirit.ownerId ? await claim(user.id) : null
  // The rest of town has never heard of someone who belongs to one person.
  if (spirit.ownerId) return mine?.id ?? null
  return (mine ?? (await claim(TOWN)))?.id ?? null
}

/** Writes it, draws it, and puts it up. */
export async function makeStory(id: string) {
  const story = await db.story.findUnique({ where: { id }, include: { spirit: true, user: true } })
  if (!story || story.status !== 'MAKING') return
  const { spirit, user } = story
  try {
    const time = townTime(story.createdAt, user?.timezone)
    // A town story belongs to whoever looked first, whose clock may not be the server's.
    const [day, part] = story.slot.split(':') as [string, TownTime['part']]
    const when: TownTime = { day, part, weekday: new Date(`${day}T12:00:00Z`).getUTCDay(), hour: time.part === part ? time.hour : { morning: 9, day: 14, evening: 20, night: 1 }[part] }
    const doing = whereIs(spirit, when, await plansOn(day))
    if (!doing) throw new Error('no routine')

    const before = await db.story.findMany({ where: { spiritId: spirit.id, status: 'READY', shot: { not: null } }, orderBy: { createdAt: 'desc' }, take: 6, select: { shot: true, caption: true } })
    const [news] = await db.townScene.findMany({ where: { ready: true, who: { has: spirit.slug }, createdAt: { gte: new Date(Date.now() - 3 * 3_600_000) } }, orderBy: { createdAt: 'desc' }, take: 1, select: { happened: true } })
    const kind = STORY_KINDS[Math.floor(Math.random() * STORY_KINDS.length)]
    const planned: Imagined | null = await imagine(spirit, { time: when, doing, kind, news: news?.happened, before: before.map((other) => `${other.shot!.replace('{look}, ', '').slice(0, 140)} ("${other.caption}")`) }).catch((error) => {
      console.warn('[story] nobody wrote one:', error instanceof Error ? error.message : error)
      return null
    })
    const fixed = planned ? null : sceneFor(spirit, kind)
    const plan = planned ?? (fixed && { shot: fixed.scene, caption: fixed.caption, camera: cameraFor(kind) })
    if (!plan) throw new Error('nothing to show')

    const [picture, personal] = await Promise.all([drawPicture(plan.shot, spirit, plan.camera), user ? remembered(user, spirit, plan.caption, doing.doing).catch(() => null) : null])
    const mediaKey = `generated/story-${id}.webp`
    await mediaStore.write(mediaKey, picture.full)
    await db.story.updateMany({ where: { id, status: 'MAKING' }, data: { status: 'READY', shot: plan.shot, caption: personal ?? plan.caption, mediaKey } })
  } catch (error) {
    console.warn('[story] could not make', spirit.slug, error instanceof Error ? error.message : error)
    await db.story.updateMany({ where: { id, status: 'MAKING' }, data: { status: 'FAILED' } })
  }
}

async function remembered(user: User, spirit: Parameters<typeof captionFor>[0] & { id: string }, caption: string, doing: string) {
  const [lore, lines] = await Promise.all([
    db.vaultItem.findMany({ where: { userId: user.id, spiritId: spirit.id, kind: 'LORE', message: { dark: false } }, orderBy: { createdAt: 'desc' }, take: 6, include: { message: { select: { role: true, text: true } } } }),
    db.message.findMany({ where: { match: { userId: user.id, spiritId: spirit.id }, dark: false, role: 'USER', kind: 'TEXT' }, orderBy: { createdAt: 'desc' }, take: 6, select: { text: true } }),
  ])
  const texts = (list: (string | null | undefined)[]) => list.filter((text): text is string => Boolean(text)).reverse()
  return captionFor(spirit, user, { caption, doing, lore: texts(lore.filter(({ message }) => message?.role === 'USER').map(({ message }) => message?.text)), said: texts(lines.map(({ text }) => text)) })
}

export async function readStoryMedia(user: User, id: string): Promise<Uint8Array<ArrayBuffer>> {
  const gone = new ApiError(404, 'story_gone', 'That story is gone.')
  const story = await db.story.findFirst({ where: { id, status: 'READY', scope: { in: [TOWN, user.id] }, createdAt: { gt: new Date(Date.now() - LIVES_MS) } }, include: { spirit: { select: { district: true } } } })
  if (!story?.mediaKey) throw gone
  const bytes = await mediaStore.read(story.mediaKey)
  if (!bytes) throw gone
  return bytes
}

/** Kept an extra day, so tomorrow's knows what not to repeat. */
async function sweep(now: Date) {
  const old = await db.story.findMany({ where: { createdAt: { lt: new Date(now.getTime() - 2 * LIVES_MS) } }, select: { id: true, mediaKey: true }, take: 50 })
  if (!old.length) return
  await db.story.deleteMany({ where: { id: { in: old.map(({ id }) => id) } } })
  await Promise.all(old.map(({ mediaKey }) => mediaKey && mediaStore.remove(mediaKey)))
}

/** The last thing they posted that this person can see, so they can be asked about it. */
export const lastStory = (user: User, spiritId: string) =>
  db.story.findFirst({ where: { spiritId, status: 'READY', scope: { in: [TOWN, user.id] }, createdAt: { gt: new Date(Date.now() - LIVES_MS) } }, orderBy: { createdAt: 'desc' }, select: { shot: true, caption: true } })
