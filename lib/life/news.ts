import 'server-only'
import { z } from 'zod'
import { thinkingAbout } from '@/lib/llm'
import { db, isUniqueViolation } from '@/lib/db'
import { ApiError } from '@/lib/http'
import type { Prisma, TownScene } from '@/lib/generated/prisma/client'
import { ask, isFit, parse, PRONOUNS, storyline, tidy, type Person } from '@/lib/life/writer'
import { plansOn } from '@/lib/life/plans'
import { ANCHOR, CHANNEL, FORECASTER, NEWS_HOURS, programme } from '@/lib/news'
import { eventOf, PLACES, sinceSix, spoken, weatherIn, type Part, type PlaceId, type TownTime } from '@/lib/town'
import type { BulletinDto, NewsPart, SceneLine } from '@/lib/types'
import { canRecord, recordNote } from '@/lib/voice-notes'
import { VOICE_OUTSIDE_CHATS } from '@/lib/voices'

/**
 * Channel Six. Four times a day Omar reads out what the residents did since the last bulletin, Ash
 * does the weather, and the people it is about are heard saying what they really said. Only what
 * everyone may see is news: nothing about a user.
 */
const TAKES = 3
/** Notes the writer gets to choose from. */
const NOTES = 8
const KEPT = 4
/** A bulletin that is this old stays silent if its recording failed. */
const RECORD_FOR_MS = 40 * 60_000
const AT_ONCE = 4
/** Recordings are by far the biggest thing in it. */
const VOICES_KEPT_DAYS = 3

const daysFrom = (day: string, days: number) => new Date(Date.parse(`${day}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
type When = { day: string; hour: number }
const isUpTo = (when: When, end: When) => when.day < end.day || (when.day === end.day && sinceSix(when.hour) <= sinceSix(end.hour))
const partsOf = (row: { parts: Prisma.JsonValue }) => row.parts as unknown as NewsPart[]
const newest = (a: When, b: When) => b.day.localeCompare(a.day) || sinceSix(b.hour) - sinceSix(a.hour)

const shape = z.object({
  hello: z.string().trim().min(12).max(280),
  stories: z.array(z.object({ note: z.coerce.number().int(), title: z.string().trim().min(4).max(60), text: z.string().trim().min(20).max(320), quote: z.coerce.number().int().nullish().catch(null) })).min(1).max(4),
  weather: z.string().trim().min(12).max(300),
  vote: z.string().trim().max(280).nullish().catch(null),
  bye: z.string().trim().min(6).max(220),
})

type Vote = { /** What came of it. */ outcome?: string; question: string; choices: string[]; about: string[]; decided: number | null; sceneId: string | null }

async function write({ scenes, seen, vote, people, time, titles }: { titles: ReadonlyMap<string, string>; scenes: TownScene[]; /** Titles from earlier today. */ seen: string[]; vote: Vote | null; people: Person[]; time: TownTime }): Promise<NewsPart[] | null> {
  const person = (slug: string) => people.find((one) => one.slug === slug)
  const nameOf = (slug: string) => person(slug)?.name ?? slug
  const linesOf = (scene: TownScene) => scene.lines as SceneLine[]
  const cast = [...new Set(scenes.flatMap(({ who }) => who))].flatMap((slug) => person(slug) ?? [])
  const plans = (await plansOn(time.day)).filter((plan) => plan.who.length > 1)
  const ahead: [string, Part, number][] = [['this afternoon', 'day', 13], ['this evening', 'evening', 18], ['tonight', 'night', 23]]
  const skies = [
    `now: ${weatherIn(time)}`,
    ...ahead.filter(([, , hour]) => sinceSix(hour) > sinceSix(time.hour)).map(([name, part]) => `${name}: ${weatherIn({ ...time, part })}`),
    `tomorrow morning: ${weatherIn({ ...time, day: daysFrom(time.day, 1), part: 'morning' })}`,
  ]
  const messages = [
    {
      role: 'system' as const,
      content: `You write the television news of a small island town: ${CHANNEL}, ${programme(time.hour).toLowerCase()}. Tiny events, reported like world affairs. Dry, warm, quick, never mean.
Omar reads it: a tarot reader and a born storyteller who loves a pause. He is Omar, so in a story about Omar he says "I" and "me", and would rather be reading anything else. He never explains that.
Ash does the weather: measures the sky from the Dome, treats small weather as a major incident, and holds a grudge against one particular cloud.

Answer with JSON only:
{"hello":"…","stories":[{"note":1,"title":"…","text":"…","quote":2}],"weather":"…","vote":null,"bye":"…"}

Everything is read out loud, so write how people talk: simple everyday words, short sentences, one idea in each, no wordplay, no lists, no emoji, no brackets, no abbreviations, no stage directions.
hello: Omar greets the town, not the channel, and teases the best story. At most 20 words.
stories: the 3 best notes, or all if there are fewer, best first. A note marked STORYLINE is one the whole town is following: those go first. After that, NEW ones. An older one only with something to add.
  note: its number. title: what it says on the screen, at most 6 words, like a headline. text: Omar tells it in 20 to 35 words, clear to someone who missed all of it: who, where, what changed.
  quote: the number of the one line in that note that is best heard from the person themselves, or null. Do not repeat or announce it in the text.
weather: Ash, 20 to 30 words. Use exactly the forecast given.
vote: only if there is a VOTE below. Omar, at most 30 words. While it is open: what is at stake, and that the town decides. Once it is decided: what won, and what came of it, which has already happened. Otherwise null.
bye: Omar signs off in one or two short sentences. Never the same way twice.

Use only what is in the notes. Make up no events, no quotes, no people, no numbers. Couples, rows and weddings are news when they are in the notes. No children, illness or death. Never mention an app, a user or being written.`,
    },
    {
      role: 'user' as const,
      content: `${spoken(time)}, ${time.hour}:00.
Today in town: ${eventOf(time.day)}.
FORECAST: ${skies.join('; ')}.

NOTES
${scenes.map((scene, index) => `${index + 1}. ${scene.day === time.day ? `${scene.hour}:00` : 'Yesterday'}, ${PLACES[scene.place as PlaceId]?.name}: ${scene.happened}${storyline(scene, titles)}\n${linesOf(scene).map((line, at) => `   (${at + 1}) ${nameOf(line.who)}: ${line.text}`).join('\n')}`).join('\n')}
${seen.length ? `\nALREADY REPORTED TODAY\n${seen.map((title) => `- ${title}`).join('\n')}\n` : ''}${vote ? `\nVOTE: ${vote.question} ${vote.decided === null ? `It is open until ${sinceSix(time.hour) < sinceSix(19) ? 'about seven this evening' : 'later tonight'}: "${vote.choices.join('" or "')}".` : `Decided: "${vote.choices[vote.decided]}". It has happened already: ${vote.outcome}`}\n` : ''}
LATER TODAY
${plans.map((plan) => `- ${plan.who.map(nameOf).join(' and ')}: ${plan.what}, at ${PLACES[plan.place].name}, in the ${plan.part}`).join('\n') || '- Nothing planned.'}

PEOPLE
${cast.map(({ name, gender, tagline }) => `- ${name} (${PRONOUNS[gender]}). ${tagline}`).join('\n')}`,
    },
  ]
  for (let take = 0; take < TAKES; take++) {
    const news = parse(shape, await ask({ messages, maxTokens: 2000, temperature: 0.85 }))
    if (!news) continue
    const plain = { scene: null, cast: [], place: null }
    const used = new Set<string>()
    const stories = news.stories.flatMap((story): NewsPart[] => {
      const scene = scenes[story.note - 1]
      if (!scene || used.has(scene.id)) return []
      used.add(scene.id)
      const about = { scene: scene.id, cast: scene.who, place: scene.place as PlaceId }
      const title = tidy(story.title).replace(/\.$/, '')
      const line = story.quote ? linesOf(scene)[story.quote - 1] : undefined
      return [{ kind: 'story', who: ANCHOR, title, text: tidy(story.text), ...about }, ...(line ? [{ kind: 'quote' as const, who: line.who, title, text: line.text, ...about }] : [])]
    })
    if (!stories.length) continue
    const parts: NewsPart[] = [
      { kind: 'hello', who: ANCHOR, title: programme(time.hour), text: tidy(news.hello), ...plain },
      ...stories,
      ...(vote && news.vote ? [{ kind: 'vote' as const, who: ANCHOR, title: vote.decided === null ? 'You decide' : 'The town decided', text: tidy(news.vote), scene: vote.sceneId, cast: vote.about, place: null }] : []),
      { kind: 'weather', who: FORECASTER, title: 'The weather, with Ash', text: tidy(news.weather), ...plain },
      { kind: 'bye', who: ANCHOR, title: 'That was the news', text: tidy(news.bye), ...plain },
    ]
    if (isFit(parts.map(({ title, text }) => `${title}\n${text}`).join('\n'), false)) return parts
  }
  return null
}

/** Puts the latest programme together, if it is time and there is anything to say. */
export async function broadcast(clock: TownTime, now: Date, people: Person[]) {
  const hour = NEWS_HOURS.findLast((at) => sinceSix(at) <= sinceSix(clock.hour))
  if (hour === undefined) return
  const slot = { day: clock.day, hour }
  const known = await db.townBulletin.findUnique({ where: { day_hour: slot }, select: { ready: true, createdAt: true } })
  if (known) {
    if (known.ready && now.getTime() - known.createdAt.getTime() < RECORD_FOR_MS) await record(slot)
    return
  }
  const [rows, earlier, paper] = await Promise.all([
    db.townScene.findMany({ where: { ready: true, day: { in: [clock.day, daysFrom(clock.day, -1)] } } }),
    db.townBulletin.findMany({ where: { day: clock.day, ready: true } }),
    db.townPaper.findFirst({ where: { day: clock.day, ready: true, question: { not: '' } } }),
  ])
  const scenes = rows.filter((scene) => isUpTo(scene, slot)).sort((a, b) => newest(a, b) || b.seat - a.seat).slice(0, NOTES)
  if (scenes.length < 2) return
  try {
    // Whoever writes this row first makes the programme.
    await db.townBulletin.create({ data: { ...slot, createdAt: now } })
  } catch (error) {
    if (isUniqueViolation(error)) return
    throw error
  }
  try {
    // Someone whose clock is behind must not hear how it went before it has.
    const outcome = paper?.sceneId ? rows.find(({ id }) => id === paper.sceneId) : undefined
    const isKnown = Boolean(outcome && isUpTo(outcome, slot))
    const vote = paper && (paper.decided === null || isKnown) ? { ...paper, outcome: outcome?.happened } : null
    const part = hour < 12 ? 'morning' : hour < 18 ? 'day' : 'evening'
    const seen = earlier.flatMap((row) => partsOf(row).filter(({ kind }) => kind === 'story').map(({ title }) => title))
    const titles = new Map((await db.townPlot.findMany({ where: { id: { in: scenes.flatMap(({ plotId }) => plotId ?? []) } }, select: { id: true, title: true } })).map(({ id, title }) => [id, title]))
    const parts = await thinkingAbout(`news:${slot.day}:${hour}`, () => write({ titles, scenes, seen, vote, people, time: { ...clock, hour, part } }))
    if (!parts) throw new Error('nobody wrote the news')
    await db.townBulletin.update({ where: { day_hour: slot }, data: { parts: parts as unknown as Prisma.InputJsonValue, ready: true } })
  } catch (error) {
    console.warn('[town] news', error instanceof Error ? error.message : error)
    await db.townBulletin.deleteMany({ where: { ...slot, ready: false } })
    return
  }
  await db.townVoice.deleteMany({ where: { day: { lt: daysFrom(clock.day, -VOICES_KEPT_DAYS) } } })
  await record(slot)
}

/** Has everyone say their part. What fails is tried again at the next look, and is captions until then. */
async function record(slot: When) {
  if (!VOICE_OUTSIDE_CHATS) return
  const row = await db.townBulletin.findUnique({ where: { day_hour: slot }, include: { voices: { select: { part: true } } } })
  const wanted = row ? partsOf(row).map((part, index) => ({ ...part, index })).filter(({ who, index }) => canRecord({ slug: who, voice: null }) && !row.voices.some(({ part }) => part === index)) : []
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let part = wanted.shift(); part; part = wanted.shift()) {
        const voice = await recordNote({ slug: part.who, voice: null }, part.text)
        if (voice) await db.townVoice.createMany({ data: [{ ...slot, part: part.index, ...voice }], skipDuplicates: true })
      }
    }),
  )
}

async function airedBy(time: TownTime, take: number) {
  const rows = await db.townBulletin.findMany({ where: { ready: true, day: { in: [time.day, daysFrom(time.day, -1)] } }, include: { voices: { select: { part: true, ms: true } } } })
  return rows.filter((row) => isUpTo(row, time)).sort(newest).slice(0, take)
}

export async function latestNews(time: TownTime): Promise<BulletinDto[]> {
  return (await airedBy(time, KEPT)).map((row) => ({
    id: `${row.day}-${row.hour}`,
    day: row.day,
    hour: row.hour,
    parts: partsOf(row).map((part, index) => {
      const voice = VOICE_OUTSIDE_CHATS && row.voices.find((one) => one.part === index)
      return { ...part, voice: voice ? { url: `/api/town/news/${row.day}-${row.hour}-${index}`, ms: voice.ms } : null }
    }),
  }))
}

/** `id` is what `latestNews` puts in the address: day, hour and part. */
export async function readNewsVoice(id: string): Promise<Uint8Array<ArrayBuffer>> {
  const found = /^(\d{4}-\d\d-\d\d)-(\d{1,2})-(\d{1,2})$/.exec(id)
  const voice = found && (await db.townVoice.findUnique({ where: { day_hour_part: { day: found[1], hour: Number(found[2]), part: Number(found[3]) } } }))
  if (!voice) throw new ApiError(404, 'voice_gone', 'That recording is gone.')
  return voice.audio
}

/** For a chat: whether this resident reads the news, or was in it. */
export async function onAir(slug: string, time: TownTime): Promise<string[]> {
  const [latest] = await airedBy(time, 1)
  if (!latest) return []
  const parts = partsOf(latest)
  const stories = parts.filter(({ kind }) => kind === 'story')
  if (slug === ANCHOR || slug === FORECASTER) {
    const mine = slug === ANCHOR ? stories.map(({ title }) => `"${title}"`).join(', ') : parts.find(({ kind }) => kind === 'weather')?.text
    return [`YOU ARE ON TELEVISION: ${slug === ANCHOR ? 'you read the news' : 'you do the weather'} on ${CHANNEL}, the town’s own channel, a few times a day. ${programme(latest.hour)} had: ${mine}. It is true, and people do ask you about it.`]
  }
  const about = stories.filter(({ cast }) => cast.includes(slug))
  return about.length ? [`YOU WERE ON THE NEWS: Omar read it out on ${CHANNEL}, under the headline "${about[0].title}". Everyone saw it. You have feelings about how it came across.`] : []
}
