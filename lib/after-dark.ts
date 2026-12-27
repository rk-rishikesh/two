/**
 * After Dark: the night quarter, for adults, on a little island across the bridge. It is
 * always night there. It has its own people, who are the only ones here that go on
 * dates (the crowd from the club has a side in town too, prisma/crowd.ts, and there they are friends), and a casino with chips that are worth nothing. Shared by the server and the page.
 */
export const NIGHT_SPOT_IDS = ['bar', 'club', 'rooftop', 'pier', 'casino'] as const
export type NightSpotId = (typeof NIGHT_SPOT_IDS)[number]

export const NIGHT_SPOTS: Record<NightSpotId, { name: string; line: string; /** For the prompt. */ scene: string; /** Things to do there, for whoever asks for an idea. */ todo: readonly string[] }> = {
  bar: {
    name: 'The Velvet Rose',
    line: 'Rain on the window, a candle on every table, and somebody’s old records.',
    scene: 'The Velvet Rose, a small candlelit bar with velvet seats, rain on the window and an old record playing',
    todo: ['Order two drinks', 'Put on another record', 'Move the candle closer'],
  },
  club: {
    name: 'The Undertow',
    line: 'Down the stairs: a tiny dance floor, old arcade machines and very cheap drinks.',
    scene: 'The Undertow, a small basement club under the street, with a crowded little dance floor, coloured lights, a row of old arcade machines and cheap drinks',
    todo: ['Step onto the dance floor', 'Put a coin in the arcade machine', 'Order two cheap drinks'],
  },
  rooftop: {
    name: 'The Rooftop',
    line: 'Two chairs, one blanket, and the biggest moon in town.',
    scene: 'a rooftop terrace high over the sea, with two chairs, one blanket, warm string lights and a huge moon',
    todo: ['Share the blanket', 'Point at the brightest star', 'Pull the chairs closer together'],
  },
  pier: {
    name: 'The Night Pier',
    line: 'A dance floor over the water, and a carousel that never closes.',
    scene: 'the end of the old pier, with a small dance floor under coloured lights and a carousel turning over the water',
    todo: ['Start a slow dance', 'Climb on the carousel', 'Lean on the railing and look at the water'],
  },
  casino: {
    name: 'The Lucky Moth',
    line: 'Cards, a wheel, and chips that are worth nothing at all.',
    scene: 'The Lucky Moth, a small old casino with red curtains and brass lamps, where everybody plays with pretend chips',
    todo: ['Order two drinks', 'Pick a lucky number', 'Raise a glass to losing everything'],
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
  'night-rio': 'club',
  'night-ivy': 'club',
  'night-priya': 'club',
  'night-theo': 'club',
  'night-kit': 'club',
  'night-margot': 'club',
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

/** Who runs which table at the Lucky Moth. */
export const TABLES: Partial<Record<string, 'blackjack' | 'roulette'>> = { 'night-cassius': 'blackjack', 'night-delphine': 'roulette' }

/** How something done looks in the chat, between asterisks: "*I order two drinks*". */
export const lineOf = (move: string) => `*I ${move[0].toLowerCase()}${move.slice(1).replace(/\byour\b/g, 'my').replace(/\byourself\b/g, 'myself')}*`

/** The deal is for grown-ups, and nobody here is near the line. */
export const YOUNGEST = 25
