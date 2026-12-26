/**
 * After Dark: the night quarter, for adults, on a little island across the bridge. It is
 * always night there. It has its own people, who are the only ones here that go on
 * dates, and a casino with chips that are worth nothing. Shared by the server and the page.
 */
export const NIGHT_SPOT_IDS = ['bar', 'rooftop', 'pier', 'casino'] as const
export type NightSpotId = (typeof NIGHT_SPOT_IDS)[number]

export const NIGHT_SPOTS: Record<NightSpotId, { name: string; line: string; /** For the prompt. */ scene: string; starters: readonly string[] }> = {
  bar: {
    name: 'The Velvet Rose',
    line: 'Rain on the window, a candle on every table, and somebody’s old records.',
    scene: 'The Velvet Rose, a small candlelit bar with velvet seats, rain on the window and an old record playing',
    starters: ['You look lovely tonight', 'What are we drinking?', 'Dance with me?'],
  },
  rooftop: {
    name: 'The Rooftop',
    line: 'Two chairs, one blanket, and the biggest moon in town.',
    scene: 'a rooftop terrace high over the sea, with two chairs, one blanket, warm string lights and a huge moon',
    starters: ['Is there room under that blanket?', 'You planned this, didn’t you?', 'Tell me something nobody knows'],
  },
  pier: {
    name: 'The Night Pier',
    line: 'A dance floor over the water, and a carousel that never closes.',
    scene: 'the end of the old pier, with a small dance floor under coloured lights and a carousel turning over the water',
    starters: ['May I have this dance?', 'Race you to the carousel', 'Walk with me a while'],
  },
  casino: {
    name: 'The Lucky Moth',
    line: 'Cards, a wheel, and chips that are worth nothing at all.',
    scene: 'The Lucky Moth, a small old casino with red curtains and brass lamps, where everybody plays with pretend chips',
    starters: ['Are you lucky tonight?', 'Loser buys the drinks', 'You’re very distracting'],
  },
}

export const nightPicture = (id: NightSpotId | 'street') => `/media/after-dark/${id}.webp`
/** Them without a background, so that they can stand in the room (scripts/art/standing.mts). */
export const standing = (slug: string) => `/media/spirits/${slug}/standing.webp`
export const isNightSpot = (id: string | null | undefined): id is NightSpotId => NIGHT_SPOT_IDS.some((spot) => spot === id)

/** Who is found where. Everybody has one place, so that they can be found again. */
const HOMES: Record<string, NightSpotId> = {
  'night-luca': 'bar',
  'night-ines': 'bar',
  'night-marlowe': 'rooftop',
  'night-anouk': 'rooftop',
  'night-rafael': 'pier',
  'night-saoirse': 'pier',
  'night-cassius': 'casino',
  'night-delphine': 'casino',
}

export const isNightfolk = (slug: string) => slug in HOMES

/** Where someone from After Dark is. Null for everybody from the town, who are friends and never a date. */
export const homeOf = ({ slug, origin }: { slug: string; origin: string }): NightSpotId | null => (origin === 'NIGHT' ? (HOMES[slug] ?? 'bar') : null)

/** The deal is for grown-ups, and nobody here is close to the line. */
export const YOUNGEST = 30
