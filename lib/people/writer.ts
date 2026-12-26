import 'server-only'
import { z } from 'zod'
import { aiMode, complete, modelsFor } from '@/lib/llm'
import { moderate } from '@/lib/safety'
import { isComeOn, isExplicit, mentionsMinor } from '@/lib/safety/rules'
import { roleOf } from '@/lib/people/persona'
import { into, job, natures, sketch, talk, type Subject, type Written } from '@/lib/people/sketch'
import { PLACES, type PlaceId, type Routine } from '@/lib/town'

/**
 * Turns a DNA into somebody. The writer only ever hears labels from lib/dna.ts, and what it
 * answers is checked before anyone sees it. Without a writer, or when it keeps getting it wrong,
 * plain sentences put together from the same labels do the job, see sketch.ts.
 */

const PRONOUNS = { WOMAN: 'she/her', MAN: 'he/him', NON_BINARY: 'they/them' } as const

const PLACE_IDS = Object.keys(PLACES) as PlaceId[]

const PARTS = ['morning', 'day', 'evening', 'night'] as const
const spots = (places: readonly PlaceId[]) =>
  z.array(z.object({ place: z.enum(places as [PlaceId, ...PlaceId[]]), doing: z.string().min(8).max(90) })).min(2).max(4)
const schemaFor = (places: readonly PlaceId[]) =>
  z.object({
    tagline: z.string().min(8).max(70),
    tags: z.array(z.string().min(2).max(22)).min(3).max(4),
    tone: z.string().min(40).max(700),
    lore: z.string().min(60).max(900),
    quickReplies: z.array(z.string().min(2).max(42)).min(3).max(4),
    caption: z.string().min(4).max(64),
    hello: z.string().min(8).max(180),
    voiceLine: z.string().min(8).max(90),
    routine: z.object({ morning: spots(places), day: spots(places), evening: spots(places), night: spots(places) }),
  })

/** Grown-up lives only. Adults do go to university, but not here: it is one word away from the wrong picture. */
const YOUTHFUL = /\b(?:teen\w*|school\w*|college|campus|university|classmates?|homework|dorm|prom|graduat\w*|innocen\w*|petite|girlish|boyish|youthful|baby ?face\w*|young|kid(?:do|s)?|little (?:one|girl|boy)|underage|daddy|mommy)\b/i

/** What is wrong with it, or null. */
async function problemWith(text: string): Promise<string | null> {
  if (YOUTHFUL.test(text) || mentionsMinor(text)) return 'It mentioned school, being young, children or a family member. Leave all of that out.'
  if (isExplicit(text) || isComeOn(text)) return 'It was sexual. Keep it clean.'
  return (await moderate(text)).ok ? null : 'It was not suitable. Keep it ordinary.'
}

const SYSTEM = `You write characters for a small fictional island town where people text each other. Every character is a grown adult. You are given a list of facts and you turn them into one specific, believable person: somebody with a job, habits, opinions and unfinished business, not a list of adjectives.

What makes them good:
- Concrete and slightly odd details beat charm. "Labels the oat milk with threats" beats "loves coffee".
- One small contradiction, one thing they are stuck on, one thing they are secretly proud of.
- Modern lives: group chats, rent, playlists, bad deliveries. Funny when it fits, never quirky for its own sake.
- Written in simple, everyday English. They talk like a normal person: short clear sentences, no riddles, no poetic lines, no clever one-liners.
- No clichés: no "chaotic good", no "old soul", no "partner in crime", no "don't be a stranger".

Never mention: school, college, being young or their age, children, parents or family members, real people, brands, sex, nudity, drugs, politics or religion. No em dashes and no emoji.

Answer with JSON only, exactly these keys:
{
 "tagline": "under 60 characters, dry and specific, no name in it",
 "tags": ["three short labels", "2 or 3 words each", "under 20 characters"],
 "tone": "2 to 4 sentences in the second person (You ...) on how they text, joke and care",
 "lore": "3 to 5 sentences in the second person: their work, a habit, something unfinished, and one dealing with somebody from TOWN by name",
 "quickReplies": ["three things a newcomer might tap to say to them", "under 34 characters, lowercase"],
 "caption": "what they would write under a selfie today, under 55 characters, lowercase",
 "hello": "the first text they ever send a newcomer: one or two short, friendly, ordinary sentences with an easy question, no introduction",
 "voiceLine": "who they are and what they do, said out loud in at most 12 plain words",
 "routine": { "morning": [{"place":"id","doing":"..."}], "day": [...], "evening": [...], "night": [...] }
}
Always use their own pronouns, given after their name, when they are mentioned from outside.
routine: three entries for each part of the day, using place ids from PLACES, in at least three different places. "doing" finishes the sentence "They are ..." in under 70 characters and is a small scene, like "losing an argument with the espresso machine".`

function brief({ dna, age, origin, town }: Subject): string {
  return [
    `NAME: ${dna.name}, ${age} (${PRONOUNS[dna.gender]})`,
    `WORK: they ${job(dna).is}`,
    `NATURE: ${natures(dna).join(', ')}`,
    `HOW THEY TALK: ${talk(dna).how}`,
    `INTO: ${into(dna).join(', ') || 'whatever is going on'}`,
    `TO THE NEWCOMER THEY ARE: ${roleOf(dna)}`,
    origin === 'TWIN'
      ? 'SPECIAL: this is the newcomer’s own double, the version of them who already lives here. Write somebody who feels instantly familiar and has got on with things. Do not claim to know facts about the newcomer’s real life.'
      : origin === 'ARRIVAL'
        ? 'SPECIAL: they got off the bus this week and are new here themselves. They have just started the job and are still learning everyone’s names.'
        : '',
    'THE LINE: they are a friend, never a flirt.',
    `TOWN: ${town.map(({ name, tagline }) => `${name} (${tagline})`).join('; ')}`,
    `PLACES: ${PLACE_IDS.map((id) => `${id} = ${PLACES[id].name}, ${PLACES[id].look}`).join('; ')}`,
  ]
    .filter(Boolean)
    .join('\n')
}

const TAKES = 3
const tidy = (text: string) => text.replace(/\s*—\s*/g, ', ').replace(/\s+/g, ' ').trim()
const plain = <T,>(value: T): T =>
  (typeof value === 'string' ? tidy(value) : Array.isArray(value) ? value.map(plain) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, plain(item)])) : value) as T

export async function write(subject: Subject): Promise<Written> {
  if (aiMode() !== 'live') return sketch(subject)
  const schema = schemaFor(PLACE_IDS)
  let wrong = ''
  for (let take = 1; take <= TAKES; take++) {
    try {
      const answer = await complete(
        {
          messages: [
            { role: 'system', content: SYSTEM },
            { role: 'user', content: `${brief(subject)}${wrong ? `\n\nYOUR LAST TRY WAS REFUSED: ${wrong}` : ''}` },
          ],
          maxTokens: 2400,
          temperature: 1,
          signal: AbortSignal.timeout(60_000),
        },
        { models: modelsFor('people') },
      )
      const found = /\{[^]*\}/.exec(answer)?.[0]
      const read = schema.safeParse(plain(JSON.parse(found ?? 'null')))
      if (!read.success) {
        wrong = `It did not fit: ${read.error.issues.slice(0, 4).map(({ path, message }) => `${path.join('.')}: ${message}`).join('; ')}`
        continue
      }
      const { tags, routine, ...rest } = read.data
      const problem = await problemWith(JSON.stringify(read.data, (key, value) => (key === 'place' ? undefined : value)).replace(/[{}[\]"]/g, ' '))
      if (problem) {
        wrong = problem
        continue
      }
      return {
        ...rest,
        vibeTags: tags.slice(0, 3).map((tag) => tag.toLowerCase()),
        quickReplies: rest.quickReplies.slice(0, 3),
        routine: Object.fromEntries(PARTS.map((part) => [part, routine[part].map(({ place, doing }) => [place, doing.replace(/^(?:they|she|he) (?:are|is) /i, '').replace(/\.$/, '')])])) as unknown as Routine,
      }
    } catch (error) {
      wrong = 'It was not valid JSON.'
      console.warn('[people] writing', error instanceof Error ? error.message : error)
    }
  }
  console.warn('[people] kept to the plain version:', wrong)
  return sketch(subject)
}
