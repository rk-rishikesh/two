import 'server-only'
import { z } from 'zod'
import { ask, isFit, parse, portrait, tidy, type Person } from '@/lib/life/writer'
import { PLAIN } from '@/lib/plain'

/**
 * What the Conductor asks of the town, one a day. Nobody knows who the Conductor is: only that
 * there is a post in the morning, that the whole town votes, and that at seven it has to be done.
 */
type Between = 'cold' | 'warm' | 'any'
export type Twist = { kind: string; how: string; votes: string; /** How the two of them should get on. */ between: Between }

export const TWISTS_OF_THE_DAY: readonly Twist[] = [
  { kind: 'locked in', between: 'cold', how: 'Two people who are not getting on are locked in together, in one small place, until one thing is settled between them. Name the place and the thing', votes: 'what they have to settle first' },
  { kind: 'swap', between: 'any', how: 'Two people do each other’s job for one evening, in front of customers. Name the hardest part of each job', votes: 'the task that one of them cannot refuse' },
  { kind: 'truth', between: 'any', how: 'One person has to answer one honest question from the other, out loud, in front of everybody at Second Cup', votes: 'which of two uncomfortable questions it is' },
  { kind: 'cook-off', between: 'any', how: 'Two people cook for the whole town, with one silly rule. The loser washes every plate', votes: 'which rule they have to cook by' },
  { kind: 'favour', between: 'cold', how: 'One person has to do the other a big favour, for a whole evening, without complaining once', votes: 'which favour it is' },
  { kind: 'debate', between: 'any', how: 'Two people argue about something the whole town already argues about, each on the side they do NOT believe in', votes: 'what they have to argue about' },
  { kind: 'dare', between: 'warm', how: 'One person is dared to do something in public they have always avoided, and the other has to make sure it happens', votes: 'which dare it is' },
  { kind: 'no phone', between: 'warm', how: 'Two friends run an errand across town with one rule that makes it much harder', votes: 'which rule makes it harder' },
  { kind: 'speech', between: 'cold', how: 'One person has to give a speech in praise of somebody they have been rude about lately', votes: 'what the speech has to include' },
  { kind: 'sell it', between: 'any', how: 'Two people have one evening to sell something useless to the town. Whoever sells less does the other’s chores for a week. Name the useless thing', votes: 'how they are allowed to sell it' },
  { kind: 'secret task', between: 'any', how: 'One person gets a secret task to do to the other, who does not know. The whole town knows', votes: 'which secret task it is' },
  { kind: 'talent night', between: 'warm', how: 'Two people have to perform together tonight, doing something neither of them can do', votes: 'what they have to perform' },
  { kind: 'give it up', between: 'any', how: 'One person has to hand the thing they love most to the other for a night. Name the thing', votes: 'what the other one may do with it' },
  { kind: 'judge', between: 'cold', how: 'One person puts the other on trial, in the park, for something small they really did. The town is the jury', votes: 'what the punishment is' },
]

type Pair = { a: string; b: string; warmth: number }
/** Whose turn it is: people who fit, and who have not had to do one lately. */
export function castTwist({ people, ties, busy, lately, random }: { people: readonly { slug: string }[]; ties: readonly Pair[]; /** In a storyline now. */ busy: readonly string[]; /** Newest first. */ lately: readonly { kind: string; about: readonly string[] }[]; random: () => number }): { twist: Twist; about: [string, string] } | null {
  const free = people.map(({ slug }) => slug).filter((slug) => !busy.includes(slug))
  const tired = lately.slice(0, 5).flatMap(({ about }) => about)
  const known = ties.filter(({ a, b }) => free.includes(a) && free.includes(b))
  const turn = (slugs: readonly string[]) => slugs.filter((slug) => tired.includes(slug)).length * 5 + random() * 4
  const pairFor = (between: Between): [string, string] | null => {
    const fitting = known.filter(({ warmth }) => (between === 'cold' ? warmth < 1 : between === 'warm' ? warmth >= 2 : true))
    const [pair] = fitting.map(({ a, b }) => ({ about: (random() < 0.5 ? [a, b] : [b, a]) as [string, string], turn: turn([a, b]) })).sort((one, other) => one.turn - other.turn)
    return pair?.about ?? null
  }
  const fresh = TWISTS_OF_THE_DAY.filter(({ kind }) => !lately.slice(0, 7).some((other) => other.kind === kind))
  const possible = fresh.flatMap((twist) => {
    const about = pairFor(twist.between)
    return about ? [{ twist, about }] : []
  })
  if (possible.length) return possible[Math.floor(random() * possible.length)]
  // A new town, where nobody knows anybody yet.
  const [one, other] = free.map((slug) => ({ slug, turn: turn([slug]) })).sort((a, b) => a.turn - b.turn)
  return one && other ? { twist: fresh.find(({ between }) => between === 'any') ?? TWISTS_OF_THE_DAY[1], about: [one.slug, other.slug] } : null
}

const shape = z.object({
  title: z.string().trim().min(3).max(50),
  why: z.string().trim().min(15).max(260),
  order: z.string().trim().min(15).max(260),
  stake: z.string().trim().min(12).max(200),
  question: z.string().trim().min(8).max(160),
  choices: z.array(z.string().trim().min(3).max(70)).length(2),
})
export type WrittenTwist = { title: string; brief: string; question: string; choices: string[] }
const TAKES = 3

export async function writeTwist({ twist, about: [one, other], tie, happened, titles }: { twist: Twist; about: [Person, Person]; tie: string | null; /** What they went through lately. */ happened: string[]; /** Earlier ones, not to repeat. */ titles: string[] }): Promise<WrittenTwist | null> {
  const messages = [
    {
      role: 'system' as const,
      content: `You are the Conductor. Nobody in this small island town has ever seen you. Every morning you post one challenge for two residents on Murmur, the town's own social network. Everybody votes, and at seven that evening it has to be done. You are calm, a little wicked, and always obeyed. You know everybody's business and you say it out loud. It is the show the whole town talks about.

Answer with JSON only:
{"title":"…","why":"…","order":"…","stake":"…","question":"…","choices":["…","…"]}

title: the name of the challenge, 2 to 5 words.
Your post comes in three parts. You speak to the two of them by name and say "you", and the whole town reads along. At most 65 words together:
why: 1 or 2 sentences. Why these two: the quarrel, the debt, the lie, the soft spot or the thing one of them did lately, told straight. Somebody who has never met them understands it.
order: 1 or 2 sentences. What they have to do tonight at seven, and where.
stake: 1 sentence. What the one who fails or gives up has to do or hand over. It has to sting, and it comes from their own life.
  An example of the tone. why: "Bee. Omar. You have not said a word to each other since the piano." order: "Tonight at seven you run Second Cup together, alone, until the last guest goes home." stake: "Whoever walks out first tells the whole town what really happened to that piano."
question: what the town votes on, one short question. It is about ${twist.votes}.
choices: two answers, at most 9 words each. Both can really be done tonight, both make trouble, and people will argue about which is better. Never "yes" against "no", and never who wins.

${PLAIN}
Everything can be done in one evening in a small town, by adults, in public and with their clothes on. It has not happened yet, so say nothing about how it goes. Embarrassing is good, cruel is not. Nothing dangerous, sexual or romantic, no drinking, no children, no illness, no real people, no brands, no emoji, no hashtags.`,
    },
    {
      role: 'user' as const,
      content: `THE TWO OF THEM
${portrait(one)}

${portrait(other)}

BETWEEN THEM: ${tie ?? 'They hardly know each other.'}
${happened.length ? `\nLATELY:\n${happened.map((line) => `- ${line}`).join('\n')}\n` : ''}${titles.length ? `\nEARLIER CHALLENGES. Nothing like these:\n${titles.map((title) => `- ${title}`).join('\n')}\n` : ''}
TODAY'S CHALLENGE: ${twist.how}. The town votes on ${twist.votes}.`,
    },
  ]
  // Once a day, and everybody reads it, so it gets the better writer.
  for (let take = 0; take < TAKES; take++) {
    const written = parse(shape, await ask({ messages, maxTokens: 700, temperature: 0.95 }, { job: 'mystery' }))
    if (!written) continue
    const clean = { title: tidy(written.title).replace(/\.$/, ''), brief: [written.why, written.order, written.stake].map((part) => tidy(part).replace(/([^.!?…])$/, '$1.')).join(' '), question: tidy(written.question), choices: written.choices.map((choice) => tidy(choice).replace(/\.$/, '')) }
    if (![one, other].every(({ name }) => clean.brief.includes(name)) || clean.choices[0].toLowerCase() === clean.choices[1].toLowerCase()) continue
    if (isFit([clean.title, clean.brief, clean.question, ...clean.choices].join('\n'))) return clean
  }
  return null
}
