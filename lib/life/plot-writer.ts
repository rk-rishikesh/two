import 'server-only'
import { z } from 'zod'
import { lifeLine } from '@/lib/life/lives'
import { SHAPES, type PlotKind } from '@/lib/life/plots'
import { ask, isFit, parse, PRONOUNS, tidy, type Person } from '@/lib/life/writer'
import { PLACE_IDS, PLACES, type PlaceId } from '@/lib/town'

/** One chapter, before it is played. `what` is all that anybody is told ahead of time. */
export type PlotStep = { who: string[]; place: PlaceId; what: string; beat: string }
export type PlotEnding = PlotStep & { outcome: string; facts: { who: string; fact: string }[] }
export type WrittenPlot = { title: string; premise: string; chapters: PlotStep[]; question: string; choices: [string, string]; endings: [PlotEnding, PlotEnding] }

const TAKES = 2
export const CHAPTERS = 3
/** More than this and nobody can follow who is talking. */
const MOST = 4

const step = { who: z.array(z.string()).min(2).max(6), place: z.string(), what: z.string().trim().regex(/^\w+ing\b/i).max(100), beat: z.string().trim().min(20).max(420) }
const shape = z.object({
  title: z.string().trim().min(3).max(60),
  premise: z.string().trim().min(20).max(320),
  chapters: z.array(z.object(step)).min(CHAPTERS).max(CHAPTERS + 1),
  question: z.string().trim().min(12).max(280),
  choices: z.array(z.string().trim().min(3).max(70)).length(2),
  endings: z.array(z.object({ ...step, outcome: z.string().trim().min(12).max(240), facts: z.array(z.object({ who: z.string(), fact: z.string().trim().min(6).max(160) })).max(6) })).length(2),
})

export async function writePlot({ kind, leads, extras, ties, happened, titles, past }: {
  kind: PlotKind
  leads: [Person, Person]
  extras: Person[]
  ties: string[]
  /** What has been going on, so it grows out of that. */
  happened: string[]
  titles: string[]
  /** What earlier stories left behind for these people. */
  past: string[]
}): Promise<WrittenPlot | null> {
  const { about, steps, ends, romance } = SHAPES[kind]
  const cast = [...leads, ...extras]
  const places = PLACE_IDS
  const messages = [
    {
      role: 'system' as const,
      content: `You plan the storylines of a town that people follow like a favourite series. The residents are fictional adults with jobs, ambitions and tempers. The best stories here are the ones real people tell at dinner: funny because they are true, with big feelings about ordinary things, and a turn nobody saw coming.

Plan one story. It is told in ${CHAPTERS} chapters over two or three days, then the people of the town vote on what happens, then it ends. Answer with JSON only:
{"title":"…","premise":"…","chapters":[{"who":["slug","slug"],"place":"id","what":"…","beat":"…"}],"question":"…","choices":["…","…"],"endings":[{"who":["slug"],"place":"id","what":"…","beat":"…","outcome":"…","facts":[{"who":"slug","fact":"…"}]},{…}]}

Everything is in simple, everyday English that someone still learning it can follow. Short sentences, one idea in each.
title: at most 5 words, like an episode of a series. Plain words, no puns on names.
premise: one or two sentences for someone who knows nobody: who wants what, and why it is a problem. Give nothing away.
chapters: exactly ${CHAPTERS}. Each is a scene with 2 to ${MOST} people in it, at one place, that CHANGES the situation. ${leads[0].name} or ${leads[1].name} is in every one, and both are in at least two.
  what: what they are there for, as a neighbour would know it beforehand. Starts with an -ing word, no names, at most 9 words, no spoilers.
  beat: what happens and what is said, in two sentences. Concrete: names, sums, days, objects, who did what. People say what they mean, and do things.
question: the turning point, for ${leads[0].name}, who has to choose. One sentence of what is going on, for someone who missed everything, then the question. At most 36 words.
choices: two things ${leads[0].name} could do, at most 8 words each, starting with a verb. The first leads to the first ending, the second to the second. Both tempting.
endings: two. The first: ${ends[0]}. The second: ${ends[1]}. Both big, both satisfying, both in front of other people. ${leads[0].name} and ${leads[1].name} are in both.
  outcome: one sentence in the past tense, with names, that the whole town will repeat.
  facts: what is true from now on, one for each lead and anybody whose life changed. Written to follow their name: "is married to …", "runs …", "no longer speaks to …".

who: only these slugs: ${cast.map(({ slug }) => slug).join(', ')}. place: only ${places.join(', ')}.
Avoid: mysterious strangers, unnamed secrets, riddles, notes nobody reads, dreams that come true, prophecies.
${romance ? 'It may be romantic: tender, funny, honest. A kiss at the very most. Nothing sexual.' : 'No romance. Nothing sexual.'} No children, no pregnancy, no real people, no brands, no illness, violence, crime against people, or death. Nobody leaves town for good. Never mention an app, players or being written.`,
    },
    {
      role: 'user' as const,
      content: `THE KIND OF STORY: ${about}
Roughly: ${steps}. Bend it to fit who they are.

LEADS
${leads.map(person).join('\n')}

OTHERS, for one or two scenes
${extras.map(person).join('\n')}

HOW THINGS STAND
${[...ties, ...past].map((line) => `- ${line}`).join('\n') || '- They hardly know each other.'}

LATELY IN TOWN, to build on if it helps
${happened.map((line) => `- ${line}`).join('\n') || '- Nothing much.'}
${titles.length ? `\nSTORIES ALREADY TOLD. This one is nothing like them:\n${titles.map((title) => `- ${title}`).join('\n')}` : ''}

PLACES
${places.map((id) => `- ${id}: ${PLACES[id].name}`).join('\n')}`,
    },
  ]
  const slugOf = (said: string) => cast.find(({ slug, name }) => [slug, name.toLowerCase()].includes(said.trim().toLowerCase()))?.slug
  const both = leads.map(({ slug }) => slug)
  const tidyStep = (item: z.infer<z.ZodObject<typeof step>>, needsBoth: boolean): PlotStep | null => {
    const who = [...new Set(item.who.flatMap((said) => slugOf(said) ?? []))]
    // Leads first, because that is whose friendship a scene changes.
    const sorted = [...both.filter((slug) => needsBoth || who.includes(slug)), ...who.filter((slug) => !both.includes(slug))].slice(0, MOST)
    const place = places.find((id) => id === item.place)
    if (!place || sorted.length < 2 || !sorted.some((slug) => both.includes(slug))) return null
    return { who: sorted, place, what: tidy(item.what).replace(/^./, (letter) => letter.toLowerCase()).replace(/\.$/, ''), beat: tidy(item.beat) }
  }
  for (let take = 0; take < TAKES; take++) {
    const plot = parse(shape, await ask({ messages, maxTokens: 2600, temperature: 1 }, { within: 110_000 }))
    if (!plot) continue
    const chapters = plot.chapters.slice(0, CHAPTERS).map((item) => tidyStep(item, false))
    const endings = plot.endings.map((item): PlotEnding | null => {
      const last = tidyStep(item, true)
      return last && { ...last, outcome: tidy(item.outcome), facts: item.facts.flatMap(({ who, fact }) => { const slug = slugOf(who); return slug ? [{ who: slug, fact: tidy(fact).replace(/\.$/, '') }] : [] }) }
    })
    if (chapters.includes(null) || endings.includes(null)) continue
    const clean = { title: tidy(plot.title).replace(/\.$/, ''), premise: tidy(plot.premise), question: tidy(plot.question), choices: plot.choices.map((choice) => tidy(choice).replace(/\.$/, '')) as [string, string] }
    const text = [clean.title, clean.premise, clean.question, ...clean.choices, ...[...chapters, ...endings].flatMap((item) => [item!.what, item!.beat]), ...endings.flatMap((item) => [item!.outcome, ...item!.facts.map(({ fact }) => fact)])].join('\n')
    if (!isFit(text, romance === true)) continue
    return { ...clean, chapters: chapters as PlotStep[], endings: endings as [PlotEnding, PlotEnding] }
  }
  return null
}

const person = ({ slug, name, age, gender, tagline }: Person) => `- ${slug}: ${name}, ${age}, ${PRONOUNS[gender]}. ${tagline} ${lifeLine(slug)}`
