import 'server-only'
import { z } from 'zod'
import { ask, isFit, parse, portrait, tidy, type Person } from '@/lib/life/writer'
import { PLAIN } from '@/lib/plain'
import { SPEECH } from '@/lib/speech'
import type { SceneLine } from '@/lib/types'

/** Writes what residents post, and what the others say to that. Everything it is told is made up: no user is ever in it. */
export type Line = { who: string; /** Which one it answers, counting the post as 0. */ to: number; text: string }
export type WrittenThread = { post: string; replies: Line[]; lovedBy: string[] }

/** What somebody posts about when nothing has happened. */
export const TOPICS = [
  'an opinion about food that most people will disagree with, stated as a fact', 'a complaint about something a neighbour does, without the name, although everybody knows who it is', 'a small argument from today that the town has to settle: who was right?',
  'a brag about something at work that went well for once', 'a question they really need an answer to by tonight', 'something they are giving away or want back, with the story behind it',
  'how things are going with the one thing they want most, honestly', 'a confession about something small they did and never told anybody', 'a rule that everybody in town should follow from now on',
  'a plan for the weekend that needs one more person', 'something nice about somebody in town, who will hate being praised in public', 'a prediction about two people in town, with a reason',
  'the worst thing a customer or a neighbour said to them this week', 'a list of three things they will never do again', 'asking for advice, and then arguing with it',
] as const

const shape = z.object({
  post: z.string().trim().max(320).nullish().catch(null),
  replies: z.array(z.object({ who: z.string(), to: z.coerce.number().int().min(0).catch(0), text: z.string().trim().min(1).max(260) })).min(2).max(9),
  hearts: z.array(z.string()).max(12).catch([]).default([]),
})
const TAKES = 3
/** The lines that show how somebody sounds are not for saying. */
const bare = (text: string) => text.toLowerCase().replace(/[^a-z ]/g, '')
const isSample = (slug: string, text: string) => SPEECH[slug]?.like.some((line) => bare(text).includes(bare(line)) || bare(line).includes(bare(text))) ?? false

export async function writeThread({ first, others, about, given, notes }: {
  /** Who posts it. Null when it is there already, by the Conductor. */
  first: Person | null
  /** Everybody who may answer. Whoever it is about comes first. */
  others: Person[]
  about: { happened: string; lines?: SceneLine[] } | { topic: string }
  /** The words that are there already. */
  given?: string
  /** How things stand between them. */
  notes: string[]
}): Promise<WrittenThread | null> {
  const cast = first ? [first, ...others] : others
  const nameOf = (slug: string) => cast.find((person) => person.slug === slug)?.name ?? slug
  const slugOf = (said: string) => cast.find(({ slug, name }) => [slug, name.toLowerCase()].includes(said.trim().replace(/^@/, '').toLowerCase()))?.slug
  const messages = [
    {
      role: 'system' as const,
      content: `You write Murmur, the social network of a small island town where everybody knows everybody. The residents are fictional adults. People from outside follow it the way they follow a reality show: they have favourites, they take sides, and they come back to see who answered whom.

Answer with JSON only:
{${first ? '"post":"…",' : ''}"replies":[{"who":"slug","to":0,"text":"…"}],"hearts":["slug"]}

${first ? `post: what ${first.name} posts, 8 to 45 words. ${'happened' in about ? `It tells their own side of it, today, while they still feel it. The first sentence says plainly who did what, with names, so that somebody who has never been here gets it. Never "what happened today" without saying what.` : 'It is about the subject below, from their own life.'}\n` : ''}replies: 4 to 7, in the order they come in, 2 to 30 words each. to: the number of the one it answers, where 0 is the post and 1 is the first reply. Several of them answer each other and not the post.
hearts: the slugs of the residents who would give the post a heart.

- They write the way each of them talks. Follow HOW THEY SOUND and HOW THEY TYPE, spelling and all. With the names covered, it is clear who is who.
- It is a real quarrel, a real laugh or real support. They take sides, correct each other's story, bring up what the other one did last week, and give in badly. Whoever it is about answers for themselves.
- Two or three people do most of the talking, and come back.
- At least one reply says something new that makes a stranger want to know more.
- Not everybody agrees, and nobody sums it up at the end.
${PLAIN}
- Posts, not speech: no quotation marks around it, no stage directions, no hashtags, no links. At most two emoji in all of it, from people who use them. Names are written plain, without @.

No flirting, nothing sexual, no children, no illness, violence or death, no real people, no brands. Never mention an app, a player, a script or being written.`,
    },
    {
      role: 'user' as const,
      content: `${first ? `POSTS: ${first.slug}\n\n` : ''}WHO
${cast.map((person) => `[${person.slug}] ${portrait(person, { typed: true })}`).join('\n\n')}
${notes.length ? `\nHOW THINGS STAND:\n${notes.map((note) => `- ${note}`).join('\n')}\n` : ''}
${given ? `THE POST, by the Conductor, whom nobody has ever seen, who sets the town a challenge every day and is always obeyed. Everybody has only just read it. It happens tonight at seven, so nobody has done any of it yet. The two it is about protest, bargain or show off, and the others say what they want to see:\n${given}\n` : ''}${
        'topic' in about ? `THE SUBJECT: ${about.topic}.` : `WHAT HAPPENED: ${about.happened}${about.lines?.length ? `\nWhat was said, which the others only know about if somebody tells them:\n${about.lines.slice(-8).map(({ who, text }) => `${nameOf(who)}: ${text}`).join('\n')}` : ''}`
      }`,
    },
  ]
  for (let take = 0; take < TAKES; take++) {
    const written = parse(shape, await ask({ messages, maxTokens: 1300, temperature: 0.95 }))
    if (!written) continue
    const clean = (text: string) => tidy(text).replace(/#\w+/g, '').replace(/@(\w)/g, '$1').replace(/\s+/g, ' ').trim()
    const post = clean(written.post ?? '')
    if (first && post.length < 12) continue
    // Whatever cannot be used is left out, and what answered it answers the post.
    const kept: Line[] = []
    const place = new Map([[0, 0]])
    for (const [index, { who, to, text }] of written.replies.entries()) {
      const slug = slugOf(who)
      const words = clean(text)
      if (!slug || !words || !isFit(words) || isSample(slug, words)) continue
      kept.push({ who: slug, to: to <= index ? (place.get(to) ?? 0) : 0, text: words })
      place.set(index + 1, kept.length)
    }
    if (kept.length < 2 || !isFit(post)) continue
    return { post, replies: kept, lovedBy: [...new Set(written.hearts.flatMap((said) => slugOf(said) ?? []))].filter((slug) => slug !== first?.slug) }
  }
  return null
}
