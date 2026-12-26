import type { GenderId } from '@/lib/taste'

/**
 * After Dark: the night quarter, for adults. It is always night there. People go on dates, and there is a
 * casino with chips that are worth nothing. Shared by the server and the page.
 */
export const NIGHT_SPOT_IDS = ['bar', 'rooftop', 'pier', 'casino'] as const
export type NightSpotId = (typeof NIGHT_SPOT_IDS)[number]

export const NIGHT_SPOTS: Record<NightSpotId, { name: string; line: string; /** For the prompt. */ scene: string; /** Said when nobody can write a fresh one. */ hello: string; starters: readonly string[] }> = {
  bar: {
    name: 'The Velvet Rose',
    line: 'Rain on the window, a candle on every table, and somebody’s old records.',
    scene: 'The Velvet Rose, a small candlelit bar with velvet seats, rain on the window and an old record playing',
    hello: 'You came. I kept you the seat by the window. What are you drinking?',
    starters: ['You look lovely tonight', 'What are we drinking?', 'Dance with me?'],
  },
  rooftop: {
    name: 'The Rooftop',
    line: 'Two chairs, one blanket, and the biggest moon in town.',
    scene: 'a rooftop terrace high over the sea, with two chairs, one blanket, warm string lights and a huge moon',
    hello: 'Hey, you. Look at that moon. I may have hoped you would come up here.',
    starters: ['Is there room under that blanket?', 'You planned this, didn’t you?', 'Tell me something nobody knows'],
  },
  pier: {
    name: 'The Night Pier',
    line: 'A dance floor over the water, and a carousel that never closes.',
    scene: 'the end of the old pier, with a small dance floor under coloured lights and a carousel turning over the water',
    hello: 'There you are. They are playing something slow, and I need someone to dance with.',
    starters: ['May I have this dance?', 'Race you to the carousel', 'Walk with me a while'],
  },
  casino: {
    name: 'The Lucky Moth',
    line: 'Cards, a wheel, and chips that are worth nothing at all.',
    scene: 'The Lucky Moth, a small old casino with red curtains and brass lamps, where everybody plays with pretend chips',
    hello: 'Oh good, my luck just walked in. Sit next to me?',
    starters: ['Are you lucky tonight?', 'Loser buys the drinks', 'You’re very distracting'],
  },
}

export const nightPicture = (id: NightSpotId | 'street') => `/media/after-dark/${id}.webp`
export const isNightSpot = (id: string | null | undefined): id is NightSpotId => NIGHT_SPOT_IDS.some((spot) => spot === id)

export const nightOf = (match: { night: string | null }): NightSpotId | null => (isNightSpot(match.night) ? match.night : null)

/** The same line the residents have for dating each other. */
export const DATING_AGE = 25

type Person = { slug: string; age: number; gender: GenderId; origin: 'TOWN' | 'MADE' | 'TWIN' | 'ARRIVAL' }

/** Who would go on a date with this user: grown, single, not the user's own twin, and somebody they said they would like to meet. */
export const mayGoOut = (person: Person, taken: readonly string[], meets: readonly GenderId[]) =>
  person.age >= DATING_AGE && person.origin !== 'TWIN' && !taken.includes(person.slug) && (!meets.length || meets.includes(person.gender))

const scatter = (text: string) => [...text].reduce((sum, letter) => Math.imul(sum ^ letter.charCodeAt(0), 16_777_619) >>> 0, 2_166_136_261)

/** Where each of them is that night. A different place most nights, and people in every one when there are enough. */
export function whosOut(slugs: readonly string[], day: string): { slug: string; spot: NightSpotId }[] {
  const start = scatter(day)
  return slugs
    .toSorted((a, b) => scatter(`${day}:${a}`) - scatter(`${day}:${b}`) || a.localeCompare(b))
    .map((slug, index) => ({ slug, spot: NIGHT_SPOT_IDS[(start + index) % NIGHT_SPOT_IDS.length] }))
}
