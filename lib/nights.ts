import 'server-only'
import { visibleTo } from '@/lib/activity'
import { mayGoOut, NIGHT_SPOTS, whosOut, type NightSpotId } from '@/lib/after-dark'
import { buildMessages, tidyReply } from '@/lib/chat/prompt'
import { db } from '@/lib/db'
import type { Spirit, User } from '@/lib/generated/prisma/client'
import { ApiError } from '@/lib/http'
import { plotsFor } from '@/lib/life/storylines'
import { aiMode, complete, forJob } from '@/lib/llm'
import { bond } from '@/lib/matches'
import { moderate } from '@/lib/safety'
import { goesTooFar, mentionsMinor } from '@/lib/safety/rules'
import { speechLine } from '@/lib/speech'
import { toTaste } from '@/lib/taste'
import { townTime } from '@/lib/town'
import type { NightDto } from '@/lib/types'

/** Who is out tonight, and where. */
export async function getNight(user: User, now = new Date()): Promise<NightDto> {
  const time = townTime(now, user.timezone)
  const [people, { couples }] = await Promise.all([
    db.spirit.findMany({ where: visibleTo(user), select: { slug: true, age: true, gender: true, origin: true } }),
    plotsFor(time, null),
  ])
  const taken = couples.flatMap(({ who }) => who)
  return { out: whosOut(people.filter((person) => mayGoOut(person, taken, user.meets)).map(({ slug }) => slug), time.day) }
}

/** Coming back within this, they are still where they were in the conversation. */
const SAME_EVENING_MS = 3 * 3_600_000
const PATIENCE_MS = 6_000

/** Sits down with somebody for the evening. From here on that chat is a date, until goodnight. */
export async function startEvening(user: User, slug: string, spot: NightSpotId, now = new Date()): Promise<void> {
  const { out } = await getNight(user, now)
  if (!out.some((one) => one.slug === slug)) throw new ApiError(409, 'not_out', 'They’re not out tonight.')
  await bond(user, slug, { quiet: true })
  const match = await db.match.findFirstOrThrow({ where: { userId: user.id, spirit: { slug } }, include: { spirit: true } })
  const last = await db.message.findFirst({ where: { matchId: match.id, dark: true }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } })
  const goesOn = match.night === spot && last !== null && now.getTime() - last.createdAt.getTime() < SAME_EVENING_MS
  if (goesOn) return
  const text = await greet(user, match.spirit, spot, last !== null)
  await db.$transaction(async (tx) => {
    // Two taps at once say hello once.
    await tx.$queryRaw`SELECT 1 FROM "Match" WHERE id = ${match.id} FOR UPDATE`
    const newer = await tx.message.findFirst({ where: { matchId: match.id, dark: true, createdAt: { gt: last?.createdAt ?? new Date(0) } }, select: { id: true } })
    await tx.match.update({ where: { id: match.id }, data: { night: spot, lastEventAt: now } })
    if (!newer) await tx.message.create({ data: { matchId: match.id, role: 'SPIRIT', kind: 'TEXT', text, dark: true } })
  })
}

async function greet(user: User, spirit: Spirit, spot: NightSpotId, before: boolean): Promise<string> {
  const { scene, hello } = NIGHT_SPOTS[spot]
  if (aiMode() !== 'live') return hello
  try {
    const answer = await complete(
      {
        messages: buildMessages({
          persona: spirit.systemPrompt,
          speech: speechLine(spirit.slug, spirit.name),
          name: spirit.name,
          reader: false,
          taste: user.tasteAt ? toTaste(user) : null,
          evening: { scene, open: true, before },
          lore: [],
          history: [],
        }),
        maxTokens: 120,
        temperature: 1,
        signal: AbortSignal.timeout(PATIENCE_MS),
      },
      forJob('friendly'),
    )
    const text = tidyReply(answer, spirit.name)
    return text && text.length <= 260 && !goesTooFar(text) && !mentionsMinor(text) && (await moderate(text)).ok ? text : hello
  } catch {
    return hello
  }
}

/** Ends it. By day they are friends again, and nothing said that night is brought up. */
export async function sayGoodnight(user: User, slug: string): Promise<void> {
  const match = await db.match.findFirst({ where: { userId: user.id, spirit: { slug } }, select: { id: true } })
  if (!match) throw new ApiError(404, 'not_bound', 'You haven’t met them yet.')
  await db.$transaction([
    db.match.update({ where: { id: match.id }, data: { night: null } }),
    db.message.updateMany({ where: { matchId: match.id, dark: true, openedAt: null }, data: { openedAt: new Date() } }),
  ])
}
