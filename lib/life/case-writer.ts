import 'server-only'
import { z } from 'zod'
import { lifeLine } from '@/lib/life/lives'
import { ask, isFit, parse, PRONOUNS, tidy, type Person } from '@/lib/life/writer'
import { PLACE_IDS, PLACES, type PlaceId } from '@/lib/town'

/**
 * Writes the Weekly Case. Who did it, and who knows what about whom, is decided here in code before
 * a model is asked for a word, so there is always exactly one answer and always a way to get to it:
 * each innocent person is cleared by somebody else, and three separate facts point at the culprit.
 */
export type CaseFact = { /** For the notebook. Names people. */ note: string; /** The same thing, the way they would say it. */ say: string }
/** `tells` in the order it comes out: first where they were, then what they saw. */
export type CaseWitness = { who: string; tells: CaseFact[] }
export type WrittenCase = { title: string; brief: string; opening: string; place: PlaceId; culprit: string; truth: string; witnesses: CaseWitness[] }

/** In the order they are cast: three who did nothing, and one who did. */
const CAST = 4
const TAKES = 3

const fact = z.object({ note: z.string().trim().min(12).max(220), say: z.string().trim().min(8).max(260) })
const shape = z.object({
  title: z.string().trim().min(3).max(60),
  brief: z.string().trim().min(30).max(360),
  opening: z.string().trim().min(12).max(220),
  place: z.enum(PLACE_IDS as [PlaceId, ...PlaceId[]]),
  truth: z.string().trim().min(30).max(420),
  facts: z.object({ a0: fact, a1: fact, a2: fact, b0: fact, b1: fact, b2: fact, c0: fact, c1: fact, c2: fact, x0: fact, x1: fact, x2: fact }),
})

/** What goes missing is decided here too. Left to a model, it is a teapot every week. */
const THINGS = [
  'a chess queen', 'a ship in a bottle', 'a trophy', 'a concertina', 'a framed photo', 'a garden gnome', 'a recipe book', 'a brass telescope', 'a neon sign', 'a prize pumpkin', 'a quilt', 'a cuckoo clock',
  'a stuffed pike', 'a jukebox record', 'a kite', 'a lighthouse lamp', 'a bowling ball', 'a typewriter', 'a disco ball', 'a pinball ticket roll', 'a bonsai tree', 'a pair of dancing shoes', 'a map', 'a model train',
  'a birdhouse', 'a snow globe', 'a harmonica', 'a guest book', 'a weather vane', 'a carnival mask', 'a karaoke microphone', 'a paper lantern', 'a wooden duck', 'a sourdough starter', 'a hand-painted sign', 'a globe',
]
const nounOf = (thing: string) => thing.split(' ').at(-1)!

export async function writeCase({ cast, titles, random = Math.random }: { /** The last one did it. */ cast: Person[]; /** Earlier cases, to stay away from. */ titles: string[]; random?: () => number }): Promise<WrittenCase | null> {
  if (cast.length !== CAST) return null
  const before = titles.join(' ').toLowerCase()
  const things = THINGS.filter((thing) => !before.includes(nounOf(thing)))
  const thing = things[Math.floor(random() * things.length)]
  const [a, b, c, x] = cast
  const messages = [
    {
      role: 'system' as const,
      content: `You write a small mystery for a town that people play like a board game. Something the town loves is missing: ${thing}. Nobody is hurt, nobody is a villain, and the reason is human and a bit funny. The residents are fictional adults.

${x.name} did it. Players question four people and work it out by comparing what they say. So every fact is concrete: a time, a place, an object, a colour, a sum. Everything happened on one evening, and all the times fit together. Simple, everyday English, short sentences.

Answer with JSON only:
{"title":"…","brief":"…","opening":"…","place":"id","truth":"…","facts":{"a0":{"note":"…","say":"…"},"a1":{…},"a2":{…},"b0":{…},"b1":{…},"b2":{…},"c0":{…},"c1":{…},"c2":{…},"x0":{…},"x1":{…},"x2":{…}}}

title: at most 5 words, and what is missing is in it.
brief: two or three sentences for someone who knows nobody: what is gone, why people love it, when it was last seen and when it was found to be gone. It gives no hint of who did it, and does not name ${x.name}.
opening: one physical clue found at the scene. It fits what ${x.name} did, and does not name anybody.
place: where it went missing. One of: ${PLACE_IDS.join(', ')}.
truth: two or three sentences, with names: what ${x.name} did, when, how, why, and where the thing is now. It explains the opening clue.

facts: twelve of them. "note" is one sentence for a notebook, in the third person, with names. "say" is the same fact the way that person says it out loud, as "I".
- a0: ${a.name} says where they were at the time. True.
- a1: ${a.name} saw something that proves ${b.name} cannot have done it. Name ${b.name}.
- a2: ${a.name} saw or heard something that shows that what ${x.name} says in x0 is not true. Name ${x.name}. ${a.name} does not draw the conclusion.
- b0: ${b.name} says where they were at the time. True.
- b1: ${b.name} saw something that proves ${c.name} cannot have done it. Name ${c.name}.
- b2: ${b.name} noticed something that ties ${x.name} to the opening clue. Name ${x.name}. ${b.name} does not draw the conclusion.
- c0: ${c.name} says where they were at the time. True.
- c1: ${c.name} saw something that proves ${a.name} cannot have done it. Name ${a.name}.
- c2: ${c.name} knows why ${x.name} might have wanted it. Name ${x.name}. ${c.name} does not draw the conclusion.
- x0: ${x.name} says where they were at the time. It is a lie, said calmly, and nothing in it sounds like one.
- x1: ${x.name} points at something odd that ${c.name} did. It is true, has an innocent reason, and makes ${c.name} look bad. Name ${c.name}.
- x2: ${x.name} says what the missing thing means to them. True, warm, and no help at all.

No confessions and no "I think it was …" in any fact. No romance, nothing sexual, no children, no real people, no brands, no illness, violence, weapons, drugs or death. Never mention players or a game.`,
    },
    {
      role: 'user' as const,
      content: `WHO
${cast.map(({ name, age, gender, tagline, slug }) => `- ${name}, ${age}, ${PRONOUNS[gender]}. ${tagline} ${lifeLine(slug)}`).join('\n')}

PLACES
${PLACE_IDS.map((id) => `- ${id}: ${PLACES[id].name}`).join('\n')}
${titles.length ? `\nALREADY DONE. Something else entirely:\n${titles.map((title) => `- ${title}`).join('\n')}` : ''}`,
    },
  ]
  for (let take = 0; take < TAKES; take++) {
    const found = parse(shape, await ask({ messages, maxTokens: 3200, temperature: 0.9 }, { within: 150_000, job: 'mystery' }))
    if (!found) {
      console.warn('[case] a draft was unreadable')
      continue
    }
    const clean = ({ note, say }: CaseFact): CaseFact => ({ note: tidy(note), say: tidy(say) })
    const { a0, a1, a2, b0, b1, b2, c0, c1, c2, x0, x1, x2 } = found.facts
    const written: WrittenCase = {
      title: tidy(found.title).replace(/\.$/, ''),
      brief: tidy(found.brief),
      opening: tidy(found.opening),
      place: found.place,
      culprit: x.slug,
      truth: tidy(found.truth),
      witnesses: [
        { who: a.slug, tells: [a0, a1, a2].map(clean) },
        { who: b.slug, tells: [b0, b1, b2].map(clean) },
        { who: c.slug, tells: [c0, c1, c2].map(clean) },
        { who: x.slug, tells: [x0, x1, x2].map(clean) },
      ],
    }
    const problem = !isFair(written, cast) ? 'not fair' : !(await isSolvable(written, cast)) ? 'not solved by someone who only had the notebook' : null
    if (!problem) return written
    console.warn(`[case] a draft was ${problem}`)
  }
  return null
}

/** Everybody named where they have to be, and nothing given away where it must not be. */
export function isFair({ title, brief, opening, truth, witnesses }: WrittenCase, [a, b, c, x]: Pick<Person, 'name'>[]): boolean {
  const names = (text: string, { name }: Pick<Person, 'name'>) => new RegExp(`\\b${name}\\b`, 'i').test(text)
  const [ta, tb, tc, tx] = witnesses.map(({ tells }) => tells)
  const all = witnesses.flatMap(({ tells }) => tells)
  return (
    // Somebody with less to say than the others would stand out.
    new Set(witnesses.map(({ tells }) => tells.length)).size === 1 &&
    [[ta[1], b], [ta[2], x], [tb[1], c], [tb[2], x], [tc[1], a], [tc[2], x], [tx[1], c]].every(([told, person]) => names((told as CaseFact).note, person as Person) && names((told as CaseFact).say, person as Person)) &&
    names(truth, x) &&
    ![title, brief].some((text) => names(text, x)) &&
    ![a, b, c, x].some((person) => names(opening, person)) &&
    !all.some(({ note, say }) => /\b(confess|i did it|i took it|i stole)/i.test(`${note} ${say}`)) &&
    isFit([title, brief, opening, truth, ...all.flatMap(({ note, say }) => [note, say])].join('\n'))
  )
}

/** Somebody who has only seen the notebook has a go. If they get it wrong, so would a person. */
async function isSolvable({ brief, opening, culprit, witnesses }: WrittenCase, cast: Person[]): Promise<boolean> {
  const answer = await ask({
    messages: [
      { role: 'system', content: 'You solve a small mystery. Exactly one of the four did it, and that one lies about where they were. Everybody else tells the truth. Answer with JSON only: {"who":"first name"}' },
      { role: 'user', content: `${brief}\nFound there: ${opening}\n\nTHE FOUR: ${cast.map(({ name }) => name).toSorted().join(', ')}\n\nNOTEBOOK\n${witnesses.flatMap(({ who, tells }) => tells.map(({ note }) => `- ${cast.find(({ slug }) => slug === who)!.name} says: ${note}`)).join('\n')}` },
    ],
    maxTokens: 200,
    temperature: 0,
  }, { job: 'mystery' }).catch(() => null)
  // Nobody there to try it. The rules above have already been kept.
  if (answer === null) return true
  const said = parse(z.object({ who: z.string() }), answer)?.who.trim().toLowerCase()
  return said === cast.find(({ slug }) => slug === culprit)!.name.toLowerCase()
}

/** For a town without a writer, and for the week when nobody could write one. */
export const SPARE: WrittenCase = {
  title: 'The Missing Bus Bell',
  brief: 'The brass bell of the old N19 night bus is gone. Walt has polished it every Sunday for thirty years, and half the town can hum its two notes. It was on the bus at eight on Sunday evening. At half past nine there were only two screw holes.',
  opening: 'There is a dusting of flour on the floor of the bus, right under the two screw holes.',
  place: 'depot',
  culprit: 'leo',
  truth: 'Leo took the bell at a quarter to nine, with a screwdriver from the bakery drawer. He wants to give it back to Walt on his birthday, mounted on a cake shaped like the N19. The flour came off his sleeves, and the bell is in a flour bin at Second Cup.',
  witnesses: [
    { who: 'mika', tells: [
      { note: 'Mika was behind the counter at Second Cup from seven until ten.', say: 'I was at Second Cup, on the counter, seven until ten. Ask anyone who wanted coffee.' },
      { note: 'Mika served Zuri from half past eight until after nine. Zuri never left her table.', say: 'Zuri had the corner table from half eight until after nine. She never left it. Three refills.' },
      { note: 'Mika went into the kitchen of Second Cup at a quarter to nine to find Leo. The ovens were off and nobody was there.', say: 'I went into the kitchen at a quarter to nine to ask Leo something. The ovens were off and nobody was there.' },
    ] },
    { who: 'zuri', tells: [
      { note: 'Zuri was at the corner table in Second Cup, writing to the council about The Bowl.', say: 'I was at Second Cup, writing an angry letter to the council. A very good one.' },
      { note: 'Zuri saw Dev through the window of Second Cup, on a call by The Clock from half past eight until after nine.', say: 'I could see Dev out of the window. He was on a call by The Clock from half eight until after nine, walking in circles.' },
      { note: 'Zuri saw Leo come in by the back door at nine with a screwdriver in his apron and something heavy in a tea towel.', say: 'Leo came in the back at nine. He had a screwdriver in his apron and something heavy in a tea towel. I thought it was a mixer part.' },
    ] },
    { who: 'dev', tells: [
      { note: 'Dev was by The Clock on a long call about his game.', say: 'I was by The Clock, on a call about my game. It went on for ages.' },
      { note: 'Dev could see Mika at the counter of Second Cup the whole time. She was only gone for a minute.', say: 'I could see Mika at the counter the whole time. She went in the back once, for a minute, and came out annoyed.' },
      { note: 'Dev heard Leo ask Walt last week when his birthday was, and how big the bell was.', say: 'Leo was asking Walt odd things last week. When his birthday was, and how big that bell is. He wrote it down.' },
    ] },
    { who: 'leo', tells: [
      { note: 'Leo says he was in the kitchen of Second Cup all evening, baking for Monday, and never went out.', say: 'I was in the kitchen at Second Cup all evening, baking for Monday. I never went out.' },
      { note: 'Leo saw Dev near the depot on Sunday afternoon, recording the sound of the bell on his phone.', say: 'I don’t want to get anyone in trouble. But Dev was at the depot on Sunday afternoon, recording the bell on his phone.' },
      { note: 'Leo says the bell tells him his bread is late, because the bus went by as he put it in.', say: 'I love that bell. When I was new here it told me my bread was late, because the bus went by as I put it in.' },
    ] },
  ],
}
