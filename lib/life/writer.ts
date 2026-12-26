import 'server-only'
import { z } from 'zod'
import type { Spirit, TownScene } from '@/lib/generated/prisma/client'
import { env } from '@/lib/env'
import { complete, forJob, LlmError, type Job } from '@/lib/llm'
import type { ChatRequest } from '@/lib/llm/types'
import { LIFE, LIFE_FIRST } from '@/lib/llm/jobs'
import { lifeLine } from '@/lib/life/lives'
import { PLAIN } from '@/lib/plain'
import { speechLine } from '@/lib/speech'
import { classify, isComeOn, isExplicit, mentionsMinor } from '@/lib/safety/rules'
import { eventOf, habitsOf, moodOf, PLACE_IDS, PLACES, spoken, weatherIn, type Part, type PlaceId, type Plan, type TownTime } from '@/lib/town'
import type { SceneLine } from '@/lib/types'

/** Writes what residents do to each other. Everything it is told is made up: no user is ever in it. */
export type Person = Pick<Spirit, 'slug' | 'name' | 'age' | 'gender' | 'tagline' | 'systemPrompt' | 'district' | 'routine'>

const TAKES = 3
const PARTS = ['morning', 'day', 'evening', 'night'] as const satisfies readonly Part[]
export const PRONOUNS: Record<Person['gender'], string> = { WOMAN: 'she/her', MAN: 'he/him', NON_BINARY: 'they/them' }

const sceneShape = z.object({
  lines: z.array(z.object({ who: z.string(), text: z.string().trim().min(1).max(220) })).min(4).max(16),
  happened: z.string().trim().min(12).max(220),
  tie: z.string().trim().min(8).max(180),
  feeling: z.coerce.number().min(-3).max(3),
  plan: z.object({ days: z.coerce.number().int().min(0).max(3), part: z.enum(PARTS), place: z.enum(PLACE_IDS as [PlaceId, ...PlaceId[]]), what: z.string().trim().regex(/^\w+ing\b/i).max(80) }).nullish().catch(null),
})
export type Written = { lines: SceneLine[]; happened: string; tie: string; feeling: number; plan: Omit<Plan, 'id' | 'who'> | null }

const who = ({ slug, name, age, gender, tagline, systemPrompt }: Person) => `${name}, ${age}, ${PRONOUNS[gender]}. ${tagline}\n${systemPrompt.split('\n\n').slice(0, 3).join('\n')}\n${lifeLine(slug)}\n${speechLine(slug, name)}`
/** The free models now and then slip a Chinese word into an English sentence. */
const STRAY = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+/gu

export const tidy = (text: string) => text.replace(STRAY, ' ').replace(/\s+/g, ' ').replace(/\*+/g, '').replace(/^["“](.*)["”]$/, '$1').trim()

export function parse<T>(shape: z.ZodType<T>, answer: string): T | null {
  const found = /\{[^]*\}/.exec(answer)?.[0]
  if (!found) return null
  try {
    return shape.safeParse(JSON.parse(found)).data ?? null
  } catch {
    return null
  }
}

const PATIENCE_MS = 20_000
/**
 * Free sellers turn people away for a few seconds at a time. Nobody is waiting for any of this, so
 * the best writer is asked twice before the others get a go. `orNobody`: better nothing than theirs.
 *
 * On Chutes the town pays, out of its own daily limit (TOWN_DAILY_USD). When that is gone, nothing
 * new happens until tomorrow, and everybody keeps to their routine.
 */
export async function ask(request: Omit<ChatRequest, 'signal'>, { orNobody = false, within = 45_000, job = 'life' as Job } = {}): Promise<string> {
  if (env.provider === 'chutes') return complete({ ...request, signal: AbortSignal.timeout(within) }, forJob(job))
  for (const wait of [0, PATIENCE_MS]) {
    if (wait) await new Promise((resolve) => setTimeout(resolve, wait))
    try {
      return await complete({ ...request, signal: AbortSignal.timeout(within) }, { job, free: LIFE_FIRST })
    } catch (error) {
      const isSlow = error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name)
      if (!(error instanceof LlmError || isSlow) || (wait && orNobody)) throw error
      // Asking a slow one again only takes longer.
      if (isSlow && !orNobody) break
    }
  }
  return complete({ ...request, signal: AbortSignal.timeout(within) }, { job, free: LIFE })
}

/** Stricter than for a chat: anything the rules are not sure of is written again rather than looked into. */
export const isFit = (text: string, romance = false) => !mentionsMinor(text) && !isExplicit(text) && (romance || !isComeOn(text)) && classify(text).verdict === 'allow'

const dayAfter = (day: string, days: number) => new Date(Date.parse(`${day}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

export type Present = { person: Person; doing: string }

export async function writeScene({ cast, place, time, tie, pasts, turn, lately, talk, romance }: {
  /** Two to four people. What it does to them is about the first two. */
  cast: Present[]
  place: PlaceId
  time: TownTime
  tie: { warmth: number; note: string } | null
  /** What happened to each of them lately. */
  pasts: string[][]
  /** What happens this time. */
  turn: string
  /** What everybody else has just been through, so nobody has the same day twice. */
  lately: string[]
  /** What two of them could gossip about. */
  talk: string[]
  romance: boolean
}): Promise<Written | null> {
  const places = PLACE_IDS
  const nameOf = (said: string) => cast.find(({ person }) => [person.slug, person.name.toLowerCase()].includes(said.trim().toLowerCase()))?.person.slug
  const [one, other] = cast
  const isCrowd = cast.length > 2
  const messages = [
    {
      role: 'system' as const,
      content: `You write what goes on between the residents of a small island town when nobody is watching. They are fictional adults with jobs, ambitions, bills, tempers and history. It is the kind of series people talk about the next day: true to life, funny because it is honest, loud when it should be loud, and never predictable.

Answer with JSON only:
{"lines":[{"who":${cast.map(({ person }) => `"${person.slug}"`).join(' or ')},"text":"…"}],"happened":"…","tie":"…","feeling":0,"plan":null}

lines: ${isCrowd ? '9 to 13' : '7 to 10'} spoken lines, 2 to 16 words each${isCrowd ? ', and everyone speaks' : ''}, the way each of them really talks. Only what is said out loud: no narration, no stage directions, no emoji.
- Whoever listens in from the first line knows what this is about by the second: name the thing, the person, the sum, the day.
- Everyone wants something, and says so. They react to what was just said: they push back, interrupt, laugh, lose their temper, change their mind.
${PLAIN}
- Two people, two voices. Follow HOW THEY SOUND for each: one may ramble while the other gives three words. Do not write everybody short and dry.
- It should be fun to overhear. Somebody makes somebody laugh, gets caught, overreacts, or makes it worse by helping.
- Match the feeling. A row is angry. Good news is loud. Heartbreak is not witty.
- Things change on the page: somebody does, decides, admits, breaks or wins something.
- No riddles, no hints about unnamed secrets, no knowing silences, no clever last word. No lines about how someone is standing or holding a cup.
happened: one plain sentence in the past tense, in simple words, that a neighbour would run across the street to tell, with names and what changed.
tie: how things stand between ${one.person.name} and ${other.person.name} now, in one sentence with both names.
feeling: from -3 (much worse) to 3 (much better), what this did to the two of them.
plan: null, unless they clearly agreed to meet again. Then {"days":0 to 3,"part":"morning"|"day"|"evening"|"night","place":one of ${places.join(', ')},"what":"what both of them are doing there, starting with an -ing word, without names, at most 9 words"}.

${romance ? 'They may be falling for each other, or out of love: tender, awkward, honest. A kiss at the very most, and nothing sexual.' : 'No flirting and nothing sexual.'} No children, no real people, no brands, no illness, violence or death. Never mention a player, a user, an app or being written.`,
    },
    {
      role: 'user' as const,
      content: `WHO
${cast.map(({ person }) => who(person)).join('\n\n')}

NOW: ${spoken(time)}, about ${time.hour}:00, ${weatherIn(time)}. ${PLACES[place].name}: ${PLACES[place].look}.
${cast.map(({ person, doing }) => `${person.name} is ${doing}, and ${moodOf(person.slug, time)}.`).join(' ')}

BETWEEN ${one.person.name.toUpperCase()} AND ${other.person.name.toUpperCase()}: ${tie ? `${tie.note} (${tie.warmth} on a scale from -10, not speaking, to 10, inseparable)` : 'They have seen each other around and never really talked.'}
${cast.map(({ person }, index) => (pasts[index]?.length ? `\nLATELY, ${person.name.toUpperCase()}:\n${pasts[index].map((line) => `- ${line}`).join('\n')}` : '')).join('')}
${talk.length ? `\nTALK OF THE TOWN:\n${talk.map((line) => `- ${line}`).join('\n')}\n` : ''}${lately.length ? `\nALREADY HAPPENED TO OTHERS TODAY. Nothing like these, not the subject, not the shape:\n${lately.map((line) => `- ${line}`).join('\n')}\n` : ''}
THIS TIME: ${turn}
Let what happened lately matter, and do not repeat it.`,
    },
  ]
  for (let take = 0; take < TAKES; take++) {
    const written = parse(sceneShape, await ask({ messages, maxTokens: 1600, temperature: 0.95 }))
    if (!written) continue
    const lines = written.lines.flatMap((line) => {
      const slug = nameOf(line.who)
      return slug ? [{ who: slug, text: tidy(line.text) }] : []
    })
    if (lines.length !== written.lines.length || new Set(lines.map((line) => line.who)).size < 2) continue
    const plan = written.plan && places.includes(written.plan.place) ? { day: dayAfter(time.day, written.plan.days), part: written.plan.part, place: written.plan.place, what: tidy(written.plan.what).replace(/^./, (letter) => letter.toLowerCase()).replace(/\.$/, '') } : null
    const [happened, state] = [tidy(written.happened), tidy(written.tie)]
    if (!isFit([...lines.map(({ text }) => text), happened, state, plan?.what ?? ''].join('\n'), romance)) continue
    return { lines, happened, tie: state, feeling: Math.round(written.feeling), plan }
  }
  return null
}

const daysShape = z.object({ days: z.array(z.object({ who: z.string(), part: z.enum(PARTS), place: z.string(), doing: z.string().trim().regex(/^\w+ing\b/i).max(90) })) })

/** What each of them gets up to on their own, so that no two days are the same. */
export async function writeDays({ people, parts, time, event }: { /** Told about today's event. Not every group is, or a whole town talks about one thing. */ event: boolean; people: Person[]; parts: readonly Part[]; time: TownTime }) {
  const places = PLACE_IDS
  const answer = await ask(
    {
      messages: [
        {
          role: 'system',
          content: `You decide what the residents of a small island town get up to on one particular day. They are fictional adults. Answer with JSON only: {"days":[{"who":"slug","part":"morning","place":"id","doing":"…"}]}

One entry for each person for each of: ${parts.join(', ')}.
place: one of ${places.join(', ')}. In the day and evening mostly where they work, as in their usual day. Otherwise wherever this particular thing would really happen. Put two or three people in the same place now and then, for different reasons.
doing: finishes the sentence "They are …". It starts with an -ing word, at most 10 words. A real thing with a reason behind it, that fits their job, their friends or something they want, and that a neighbour would mention to someone: helping, fixing, selling, avoiding, practising, waiting for, losing. Often it is a step towards what they want, or trouble with it. Not whimsy: nobody counts, ranks, stares at or whispers to objects, and nobody sorts pebbles by how sad they look. Good ones: "hiding from Noor, who wants him to run", "redoing the sign Jonah spelled wrong", "selling the last six rolls to one very hungry man". New things, not their usual ones. Nothing sexual, no children, no brands, no emoji.`,
        },
        {
          role: 'user',
          content: `${spoken(time).split(' ')[0]}, ${weatherIn(time)}.${event ? ` Today in town: ${eventOf(time.day)}. It matters to one of them, for one part of the day.` : ''}

PLACES
${places.map((id) => `- ${id}: ${PLACES[id].name}`).join('\n')}

PEOPLE
${people.map((person) => `- ${person.slug}: ${person.name} (${PRONOUNS[person.gender]}), ${person.tagline} ${lifeLine(person.slug)} Usually: ${parts.flatMap((part) => habitsOf(person.slug)?.[part].slice(0, 2).map(([place, doing]) => `${doing} (${place})`) ?? []).join('; ')}`).join('\n')}`,
        },
      ],
      maxTokens: 1800,
      temperature: 1,
    },
    // Everyone has a routine to fall back on, and it is better than a dull day.
    { orNobody: true },
  )
  const written = parse(daysShape, answer)
  if (!written) return null
  const taken = new Set<string>()
  const days: { who: string[]; part: Part; place: PlaceId; what: string }[] = []
  for (const item of written.days) {
    const slug = people.find((person) => person.slug === item.who.toLowerCase())?.slug
    const place = places.find((id) => id === item.place)
    const what = tidy(item.doing).replace(/^./, (letter) => letter.toLowerCase()).replace(/\.$/, '')
    if (!slug || !place || !parts.includes(item.part) || taken.has(`${slug}${item.part}`) || !isFit(what)) continue
    taken.add(`${slug}${item.part}`)
    days.push({ who: [slug], part: item.part, place, what })
  }
  return days
}

/** Tells an editor that people are following this one. */
export const storyline = ({ plotId }: Pick<TownScene, 'plotId'>, titles: ReadonlyMap<string, string>) => (plotId && titles.has(plotId) ? ` (STORYLINE: “${titles.get(plotId)}”)` : '')

const paperShape = z.object({
  headline: z.string().trim().min(8).max(90),
  lead: z.string().trim().min(20).max(420),
  items: z.array(z.object({ title: z.string().trim().min(4).max(70), text: z.string().trim().min(12).max(300), scene: z.coerce.number().int().nullish().catch(null) })).min(1).max(4),
  question: z.object({ ask: z.string().trim().min(12).max(240), about: z.array(z.string()).length(2), choices: z.array(z.string().trim().min(3).max(60)).length(2) }),
})

export async function writePaper({ scenes, people, plans, time, titles }: { scenes: TownScene[]; /** Storylines, by id. */ titles: ReadonlyMap<string, string>; people: Person[]; plans: Plan[]; time: TownTime }) {
  const seen = new Set(scenes.flatMap((scene) => scene.who))
  const cast = people.filter((person) => seen.has(person.slug))
  const names = (slugs: string[]) => slugs.map((slug) => people.find((person) => person.slug === slug)?.name ?? slug).join(' and ')
  const messages = [
    {
      role: 'system' as const,
      content: `You are the editor, and only employee, of The Last Stop, the morning paper of a small island town. The lives of its people, taken completely seriously. Dry, affectionate, never mean.

Answer with JSON only:
{"headline":"…","lead":"…","items":[{"title":"…","text":"…","scene":1}],"question":{"ask":"…","about":["slug","slug"],"choices":["…","…"]}}

Simple, clear English throughout: everyday words, short sentences, no wordplay.
headline: at most 9 words, about the best story. A note marked STORYLINE is one the whole town is following, so those go first. lead: that story in two sentences.
items: 2 or 3 other stories, a title of at most 6 words and one or two sentences each. scene: the number of the note it comes from.
question: what readers vote on today. Something one person in the notes could do this evening about another, that would change things between them.
  ask: one sentence that tells someone who knows nothing what is going on, then the question. At most 32 words, both names.
  about: the slug of who has to choose, then of who it is about.
  choices: two different things that person could actually do tonight, at most 8 words each, starting with a verb. Both tempting, neither obviously right, never "yes" against "no".
  An example of the kind: "Tess found the letter Wren meant to throw away, and has not said so. What does Tess do with it tonight?" with "Slip it back unread" and "Read it out loud to Wren".

Use only what is in the notes and today’s event. Make up no other events, no quotes and no people. Couples, rows and weddings are news when they are in the notes. No guessing about who fancies whom. No children, illness or death.`,
    },
    {
      role: 'user' as const,
      content: `${spoken(time)}, ${weatherIn(time)}. Today’s event, worth an item or a mention: ${eventOf(time.day)}.

NOTES
${scenes.map((scene, index) => `${index + 1}. ${PLACES[scene.place as PlaceId]?.name ?? 'In town'}: ${scene.happened}${storyline(scene, titles)}`).join('\n')}

LATER TODAY
${plans.filter((plan) => plan.who.length > 1).map((plan) => `- ${names(plan.who)}: ${plan.what}, at ${PLACES[plan.place].name}, in the ${plan.part}`).join('\n') || '- Nothing planned.'}

PEOPLE
${cast.map((person) => `- ${person.slug}: ${person.name} (${PRONOUNS[person.gender]}). ${person.tagline}`).join('\n')}`,
    },
  ]
  for (let take = 0; take < TAKES; take++) {
    const paper = parse(paperShape, await ask({ messages, maxTokens: 1800, temperature: 0.8 }))
    if (!paper) continue
    const about = paper.question.about.map((slug) => cast.find((person) => person.slug === slug.toLowerCase() || person.name === slug)?.slug)
    if (!about[0] || !about[1] || about[0] === about[1]) continue
    const items = paper.items.map((item) => ({ title: tidy(item.title), text: tidy(item.text), scene: scenes[(item.scene ?? 0) - 1]?.id ?? null }))
    const flat = { headline: tidy(paper.headline).replace(/\.$/, ''), lead: tidy(paper.lead), question: tidy(paper.question.ask), choices: paper.question.choices.map((choice) => tidy(choice).replace(/\.$/, '')) }
    if (!isFit([flat.headline, flat.lead, flat.question, ...flat.choices, ...items.flatMap(({ title, text }) => [title, text])].join('\n'), false)) continue
    return { ...flat, items, about: about as string[] }
  }
  return null
}
