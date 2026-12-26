import 'server-only'
import { intentsOf, JOBS, lookOf, pickOne, toDna, yearsOf, type Dna } from '@/lib/dna'
import { db, isUniqueViolation } from '@/lib/db'
import type { Prisma, Spirit, User } from '@/lib/generated/prisma/client'
import type { SpiritOrigin } from '@/lib/generated/prisma/enums'
import { ApiError } from '@/lib/http'
import { aiMode } from '@/lib/llm'
import { mediaStore } from '@/lib/media'
import { drawPortrait, paintPlaceholder } from '@/lib/people/portrait'
import { personaOf } from '@/lib/people/persona'
import { sketch, type Subject, type Written } from '@/lib/people/sketch'
import { write } from '@/lib/people/writer'
import { enforceLimit, isWithin, LIMITS } from '@/lib/rate-limit'
import { canDraw } from '@/lib/snap-image'
import { toPublic } from '@/lib/spirits'
import { PLACES } from '@/lib/town'
import type { PeopleDto } from '@/lib/types'
import { VOICE_BY_GENDER } from '@/lib/voices'

/** People who belong to one user: the ones they made, their twin, and whoever got off the bus. */

/** How many someone can keep, so that everybody still gets a turn. */
export const MOST_MADE = 8
/** Longer than writing and drawing ever take. After this, whoever was at it is gone. */
const STALE_MS = 4 * 60_000

const isMaking = (spirit: Pick<Spirit, 'makingAt'>, now: number) => spirit.makingAt !== null && now - spirit.makingAt.getTime() < STALE_MS

export async function getPeople(user: User, now = new Date()): Promise<PeopleDto> {
  const own = await db.spirit.findMany({ where: { ownerId: user.id }, orderBy: { createdAt: 'desc' }, include: { snaps: { where: { kind: 'STORY' } } } })
  return {
    people: own.filter(({ active }) => active).map(toPublic),
    // Someone who is on the way is a surprise until they are here.
    making: own
      .filter((spirit) => spirit.origin !== 'ARRIVAL' && (!spirit.active || isMaking(spirit, now.getTime())))
      .map((spirit) => ({ slug: spirit.slug, name: spirit.name, twin: spirit.origin === 'TWIN', state: isMaking(spirit, now.getTime()) ? ('making' as const) : ('failed' as const) })),
    left: Math.max(0, MOST_MADE - own.filter(({ origin }) => origin === 'MADE').length),
  }
}

const PALETTE = [['#FF7A59', '#FFD23D'], ['#4FD8C8', '#35A9FF'], ['#FF5C8A', '#A868FF'], ['#7CD992', '#FFD23D'], ['#A08BFF', '#4FD8C8'], ['#FFB53D', '#FF5C8A'], ['#35A9FF', '#C9A7FF'], ['#F2F2F2', '#FF7A59']] as const

/** Everything about them that goes in a row, from what was picked and what was written. */
function columnsOf(subject: Subject, written: Written) {
  return {
    tagline: written.tagline,
    vibeTags: written.vibeTags,
    quickReplies: written.quickReplies,
    caption: written.caption,
    greeting: written.hello,
    voiceLine: written.voiceLine,
    systemPrompt: personaOf(subject, written),
    routine: written.routine as unknown as Prisma.InputJsonValue,
  }
}

const pictureUrl = (slug: string, face: number, kind: 'avatar' | 'portrait') => `/api/people/${slug}/${kind}-${face}`
const pictureKey = (slug: string, face: number, kind: 'avatar' | 'portrait') => `generated/person-${slug}-${face}-${kind}.webp`

/** Writes the row, with a plain version of them in it. `make` does the slow part. Null when that slug is taken. */
export async function begin(user: User, dna: Dna, origin: Exclude<SpiritOrigin, 'TOWN' | 'NIGHT'>, slug: string, now = new Date()): Promise<string | null> {
  const age = yearsOf(dna)
  const { place } = JOBS.find(({ id }) => id === dna.job)!
  const [accent, accentAlt] = pickOne(PALETTE, Math.random)
  try {
    await db.spirit.create({
      data: {
        slug,
        origin,
        ownerId: user.id,
        dna,
        active: false,
        makingAt: now,
        name: dna.name,
        age,
        gender: dna.gender,
        district: PLACES[place].district,
        vibes: dna.vibes,
        intents: intentsOf(dna),
        format: 'MESSENGER',
        accent,
        accentAlt,
        voice: pickOne(VOICE_BY_GENDER[dna.gender], Math.random),
        look: lookOf(dna),
        avatarUrl: '',
        teaserSnapUrl: '',
        mapX: 0,
        mapY: 0,
        // After the town's own, newest first is up to whoever sorts.
        sortOrder: 1000,
        ...columnsOf({ dna, age, origin, town: [] }, sketch({ dna, age, origin, town: [] })),
      },
    })
    return slug
  } catch (error) {
    if (isUniqueViolation(error)) return null
    throw error
  }
}

/** Someone tapped their way to a person. Returns who still has to be made. */
export async function createPerson(user: User, picks: unknown, address: string): Promise<string> {
  const dna = toDna(picks)
  if (!dna) throw new ApiError(400, 'bad_dna', 'Something in there doesn’t go together. Have another look.')
  const own = await db.spirit.findMany({ where: { ownerId: user.id }, select: { origin: true } })
  if (dna.twin && own.some(({ origin }) => origin === 'TWIN')) throw new ApiError(409, 'one_twin', 'You already have a twin. There’s only one of you.')
  if (!dna.twin && own.filter(({ origin }) => origin === 'MADE').length >= MOST_MADE) throw new ApiError(409, 'full_house', `You’ve made ${MOST_MADE} people. Say goodbye to someone first.`)
  await spend(user, address)
  const id = crypto.randomUUID().replaceAll('-', '')
  // One twin each, whatever two taps at once may think.
  const slug = await begin(user, dna, dna.twin ? 'TWIN' : 'MADE', dna.twin ? `twin-${user.id.replaceAll('-', '')}` : `made-${id.slice(0, 16)}`)
  if (!slug) throw new ApiError(409, 'one_twin', 'You already have a twin. There’s only one of you.')
  return slug
}

const TOMORROW = 'That’s all the people the town can take today. Try again tomorrow.'
async function spend(user: User, address: string) {
  await enforceLimit(LIMITS.makeFast, user.id)
  for (const [limit, subject] of [[LIMITS.make, user.id], [LIMITS.makeAddress, address], [LIMITS.makeTown, 'all']] as const) {
    if (!(await isWithin(limit, subject))) throw new ApiError(429, 'enough_today', TOMORROW)
  }
}

const mine = async (user: User, slug: string) => {
  const spirit = await db.spirit.findFirst({ where: { slug, ownerId: user.id } })
  if (!spirit) throw new ApiError(404, 'no_spirit', 'There’s nobody by that name.')
  return spirit
}

/** Another face for someone who is here, or another go for someone who did not work out. */
export async function claimFace(user: User, slug: string, address: string, now = new Date()): Promise<string> {
  const spirit = await mine(user, slug)
  if (isMaking(spirit, now.getTime())) throw new ApiError(409, 'busy', 'Hold on, they’re still getting ready.')
  await spend(user, address)
  const { count } = await db.spirit.updateMany({ where: { id: spirit.id, makingAt: spirit.makingAt }, data: { makingAt: now } })
  if (!count) throw new ApiError(409, 'busy', 'Hold on, they’re still getting ready.')
  return slug
}

/** Writes and draws at the same time. Nobody sees them until both are done. */
export async function make(slug: string) {
  const spirit = await db.spirit.findUnique({ where: { slug } })
  const dna = toDna(spirit?.dna)
  if (!spirit?.ownerId || !dna || !spirit.makingAt) return
  const mineStill = { id: spirit.id, makingAt: spirit.makingAt }
  try {
    const town = spirit.active ? [] : await db.spirit.findMany({ where: { origin: 'TOWN', active: true }, select: { name: true, tagline: true }, orderBy: { sortOrder: 'asc' } })
    const subject: Subject = { dna, age: spirit.age, origin: spirit.origin, town }
    const { shot } = JOBS.find(({ id }) => id === dna.job)!
    const [written, picture] = await Promise.all([
      // Someone with a history keeps it. Only their face changes.
      spirit.active ? null : write(subject),
      canDraw() && aiMode() === 'live' ? drawPortrait(spirit, shot) : paintPlaceholder(spirit.accent, spirit.accentAlt, spirit.name),
    ])
    const face = spirit.face + 1
    await Promise.all([mediaStore.write(pictureKey(slug, face, 'avatar'), picture.avatar), mediaStore.write(pictureKey(slug, face, 'portrait'), picture.portrait)])
    const { count } = await db.spirit.updateMany({
      where: mineStill,
      data: { ...(written && columnsOf(subject, written)), active: true, makingAt: null, face, avatarUrl: pictureUrl(slug, face, 'avatar'), teaserSnapUrl: pictureUrl(slug, face, 'portrait') },
    })
    // Sent away while they were getting ready.
    await forget(slug, count ? spirit.face : face)
  } catch (error) {
    console.warn('[people] could not make', slug, error instanceof Error ? error.message : error)
    await db.spirit.updateMany({ where: mineStill, data: { makingAt: null } })
    // Nobody was told that they were coming, so nobody has to know that they did not.
    if (spirit.origin === 'ARRIVAL') await db.spirit.deleteMany({ where: { id: spirit.id, active: false } })
  }
}

const forget = (slug: string, face: number) => (face ? Promise.all((['avatar', 'portrait'] as const).map((kind) => mediaStore.remove(pictureKey(slug, face, kind)))) : null)

/** They leave town, and everything between you goes with them. */
export async function sayGoodbye(user: User, slug: string) {
  const spirit = await mine(user, slug)
  const [snaps, stories] = await Promise.all([
    db.snap.findMany({ where: { spiritId: spirit.id, kind: 'GENERATED' }, select: { mediaKey: true } }),
    db.story.findMany({ where: { spiritId: spirit.id }, select: { mediaKey: true } }),
  ])
  await db.spirit.deleteMany({ where: { id: spirit.id, ownerId: user.id } })
  await Promise.all([forget(slug, spirit.face), ...[...snaps, ...stories].map(({ mediaKey }) => mediaKey && mediaStore.remove(mediaKey))])
}

const PICTURE = /^(avatar|portrait)-(\d{1,4})$/

/** Only their owner ever gets to see them. */
export async function readPicture(user: User, slug: string, name: string): Promise<Uint8Array<ArrayBuffer>> {
  const gone = new ApiError(404, 'picture_gone', 'That picture is gone.')
  const [, kind, face] = PICTURE.exec(name) ?? []
  const spirit = kind ? await db.spirit.findFirst({ where: { slug, ownerId: user.id, active: true } }) : null
  if (!spirit || spirit.face !== Number(face) ) throw gone
  const bytes = await mediaStore.read(pictureKey(slug, spirit.face, kind as 'avatar' | 'portrait'))
  if (!bytes) throw gone
  return bytes
}
