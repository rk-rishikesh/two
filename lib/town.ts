/**
 * Where everyone is and what they are up to. Worked out from the clock, so the map, the chat and
 * the stories always agree, and tomorrow is not the same as today.
 */
import type { DistrictId } from '@/lib/types'

export type Part = 'morning' | 'day' | 'evening' | 'night'
/** `day` turns over at six in the morning, so a night is all one night. Weekday 0 is Sunday. */
export type TownTime = { day: string; weekday: number; hour: number; part: Part }

export function townTime(at: Date, timeZone?: string | null): TownTime {
  const read = (when: Date, zone?: string) => {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(when)
    const get = (type: string) => parts.find((part) => part.type === type)!.value
    return { day: `${get('year')}-${get('month')}-${get('day')}`, hour: Number(get('hour')) }
  }
  let zone = timeZone ?? undefined
  try {
    read(at, zone)
  } catch {
    zone = 'UTC'
  }
  const { hour } = read(at, zone)
  const { day } = read(new Date(at.getTime() - 6 * 3_600_000), zone)
  const part = hour < 6 || hour >= 23 ? 'night' : hour < 12 ? 'morning' : hour < 18 ? 'day' : 'evening'
  return { day, weekday: new Date(`${day}T12:00:00Z`).getUTCDay(), hour, part }
}

/** How far into the town's day an hour is, from 0 at six in the morning. */
export const sinceSix = (hour: number) => (hour + 18) % 24

/** Minutes on the town's clock, for putting things in order: what one person's clock has not got to yet has not happened for them. */
export const minuteOf = (day: string, hour: number, minute = 0) => Date.parse(`${day}T00:00:00Z`) / 60_000 + sinceSix(hour) * 60 + minute
export function clockAt(at: Date, timeZone?: string | null): number {
  const { day, hour } = townTime(at, timeZone)
  const minuteIn = (zone?: string) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: zone, minute: 'numeric' }).format(at))
  try {
    return minuteOf(day, hour, minuteIn(timeZone ?? undefined))
  } catch {
    return minuteOf(day, hour, minuteIn('UTC'))
  }
}

/** Positions are on the painting, public/media/town/island.webp, taken as 1725 by 960 (components/map/sheet.ts). The town is on the left 1200 of it, and After Dark is across the bridge. `look` is what an image model is told. */
type Place = { name: string; district: DistrictId; x: number; y: number; look: string }
export const PLACES = {
  shop: { name: 'Corner Shop', district: 'CORNER', x: 362, y: 492, look: 'a small, crowded corner shop with full shelves and a worn counter' },
  plants: { name: 'Still Alive', district: 'CORNER', x: 330, y: 300, look: 'a small plant shop crammed with ferns and hanging pots' },
  clock: { name: 'The Clock', district: 'CORNER', x: 517, y: 572, look: 'a small town square with an old iron street clock' },
  depot: { name: 'Bus Depot', district: 'CORNER', x: 655, y: 655, look: 'a small brick bus depot with an old double-decker night bus' },
  kitchen: { name: 'Walt’s Kitchen', district: 'CORNER', x: 300, y: 662, look: 'a small, tidy, old-fashioned kitchen in a terraced house' },
  park: { name: 'Riverside Park', district: 'CORNER', x: 775, y: 708, look: 'a small riverside park with benches, old trees and a gravel path' },
  cafe: { name: 'Second Cup', district: 'CORNER', x: 702, y: 532, look: 'a small, busy coffee shop with mismatched chairs and a fogged-up window' },
  gym: { name: 'The Shed', district: 'CORNER', x: 150, y: 560, look: 'a gritty little gym in an old wooden boat shed, with iron weights and one long mirror' },
  bowl: { name: 'The Bowl', district: 'CORNER', x: 985, y: 735, look: 'a concrete skate bowl painted with murals, at the edge of a park' },
  dome: { name: 'The Dome', district: 'OBSERVATORY', x: 830, y: 218, look: 'the inside of an old observatory dome with a large telescope' },
  library: { name: 'Star Library', district: 'OBSERVATORY', x: 880, y: 600, look: 'an old observatory library with brass instruments and star charts' },
  cards: { name: 'Omar’s Room', district: 'OBSERVATORY', x: 805, y: 385, look: 'a small lamplit room full of cushions with a low card table' },
  attic: { name: 'The Attic', district: 'OBSERVATORY', x: 572, y: 285, look: 'an attic full of paper, ledgers and lanterns under sloping beams' },
} as const satisfies Record<string, Place>
export type PlaceId = keyof typeof PLACES
export const PLACE_IDS = Object.keys(PLACES) as PlaceId[]
/** Where the bus gave up (lib/story.ts): the red one in the painting. */
export const LAST_STOP = { name: 'Last Stop', x: 628, y: 716 }

/** `doing` finishes the sentence "Walt is…". */
export type Doing = { place: PlaceId; doing: string }
export type Routine = Record<Part, readonly (readonly [PlaceId, string])[]>

const ROUTINES: Record<string, Routine> = {
  jonah: {
    morning: [['shop', 'handing over the till and refusing to go home'], ['park', 'losing an argument with a pigeon'], ['clock', 'eating breakfast that is technically dinner']],
    day: [['plants', 'apologising to a plastic plant'], ['park', 'asleep on a bench with a comic on his face'], ['shop', 'in on his day off, for the biscuits']],
    evening: [['shop', 'opening up and ranking the new crisps'], ['shop', 'building a tower out of soup'], ['clock', 'collecting opinions about sandwiches']],
    night: [['shop', 'writing a new Law behind the till'], ['shop', 'mopping badly'], ['shop', 'doing an impression of the fridge']],
  },
  noor: {
    morning: [['clock', 'counting the run club in'], ['park', 'cheering for whoever is last'], ['park', 'stretching on a wet bench']],
    day: [['clock', 'coaching someone on a bench'], ['plants', 'trading posture tips for fern advice'], ['kitchen', 'dropping off oranges for Walt']],
    evening: [['park', 'running one slow lap to think'], ['clock', 'planning Saturday’s route'], ['shop', 'buying bananas and being roasted for it']],
    night: [['park', 'watching the river, shoes still on'], ['clock', 'putting up a sign for tomorrow’s run']],
  },
  walt: {
    morning: [['kitchen', 'on his third pot of tea'], ['depot', 'feeding Biscuit, the depot cat'], ['park', 'on the good bench with the paper']],
    day: [['kitchen', 'mending a radio that isn’t broken'], ['depot', 'showing someone the old N19'], ['clock', 'waiting for nobody, happily']],
    evening: [['kitchen', 'making soup for two, just in case'], ['plants', 'being given another fern'], ['depot', 'listening to the last buses come in']],
    night: [['kitchen', 'up, with the kettle on'], ['shop', 'buying tea and not laughing at a joke'], ['depot', 'sitting in the driver’s seat, engine off']],
  },
  bee: {
    morning: [['plants', 'watering everyone by name'], ['plants', 'taking the sick ones out for sun'], ['clock', 'giving away cuttings']],
    day: [['plants', 'repotting something dramatic'], ['park', 'identifying a tree out loud'], ['plants', 'refusing to sell a favourite']],
    evening: [['plants', 'setting out chairs for film night'], ['kitchen', 'teaching Walt about drainage'], ['plants', 'arguing with a film from 1987']],
    night: [['plants', 'closing up and saying goodnight to forty plants'], ['plants', 'watching the credits to the end'], ['shop', 'forgiving Jonah, slowly']],
  },
  selene: {
    morning: [['library', 'inking a chart before the phone rings'], ['cards', 'playing the next move in a slow chess game'], ['park', 'walking and pretending not to people-watch']],
    day: [['library', 'explaining a rising sign to a sceptic'], ['clock', 'guessing strangers’ birthdays'], ['library', 'hiding the good biscuits']],
    evening: [['library', 'lighting the lamps one by one'], ['dome', 'letting Juno win an argument'], ['cards', 'being called the management']],
    night: [['library', 'reading charts by one lamp'], ['dome', 'in the good chair, looking up'], ['library', 'writing a letter she won’t send']],
  },
  omar: {
    morning: [['cards', 'drinking the first coffee and not talking yet'], ['shop', 'buying dates and a newspaper'], ['cards', 'shaking crumbs out of forty cushions']],
    day: [['cards', 'dealing for a nervous regular'], ['clock', 'telling a story to whoever sits down'], ['library', 'losing at chess on purpose']],
    evening: [['cards', 'shuffling by lamplight'], ['cards', 'hearing the end of someone’s long story'], ['plants', 'at film night, narrating']],
    night: [['cards', 'laying out one last card for himself'], ['attic', 'asking Wren about tomorrow’s cards'], ['cards', 'trying to get wax off a table']],
  },
  juno: {
    morning: [['dome', 'asleep at a desk full of star maps'], ['dome', 'closing the dome after a long night'], ['clock', 'buying the biggest coffee in town']],
    day: [['dome', 'photographing the sun, safely'], ['park', 'pointing at the daytime moon'], ['library', 'borrowing biscuits and denying it']],
    evening: [['dome', 'opening the dome'], ['dome', 'lining up tonight’s first object'], ['clock', 'showing a queue of people Saturn']],
    night: [['dome', 'at the eyepiece, saying oh'], ['dome', 'timing a pulsar on the desk with two fingers'], ['library', 'making tea for the sceptic side of the building']],
  },
  wren: {
    morning: [['attic', 'writing down last night before it goes'], ['park', 'half awake under the biggest tree'], ['library', 'looking up a word for a kind of fog']],
    day: [['attic', 'sorting dreams by weather'], ['plants', 'asleep between two ferns'], ['clock', 'asking people what colour it was']],
    evening: [['plants', 'falling asleep at film night'], ['attic', 'lighting the lanterns'], ['cards', 'telling Omar something unsettling']],
    night: [['attic', 'listening to the town sleep'], ['attic', 'on page four thousand and something'], ['dome', 'looking at the dark bits between the stars']],
  },
}
/** Thursday is film night in the back of the plant shop. */
const FILM_NIGHT: Record<string, string> = { bee: 'running film night, whispering facts', wren: 'asleep at film night already', jonah: 'at film night, asking who that guy is', walt: 'at film night with his own cushion' }

function hash(text: string) {
  let value = 2166136261
  for (let index = 0; index < text.length; index++) value = Math.imul(value ^ text.charCodeAt(index), 16777619)
  value ^= value >>> 15
  return Math.imul(value, 2246822507) >>> 0
}

/** Something people agreed to do. It comes before what they usually do. */
export type Plan = { id: string; day: string; part: Part; place: PlaceId; who: string[]; what: string }

/** Null for someone without a routine. People made in the app bring their own. */
export function whereIs({ slug, routine }: { slug: string; routine?: unknown }, time: TownTime, plans: readonly Plan[] = []): Doing | null {
  const theirs = plans.filter(({ day, part, who }) => day === time.day && part === time.part && who.includes(slug))
  // What they agreed with someone else, then what they had in mind for themselves.
  const plan = theirs.find(({ who }) => who.length > 1) ?? theirs[0]
  if (plan) return { place: plan.place, doing: plan.what }
  if (time.weekday === 4 && time.part === 'evening' && FILM_NIGHT[slug]) return { place: 'plants', doing: FILM_NIGHT[slug] }
  const options = ((routine as Routine | null | undefined) ?? ROUTINES[slug])?.[time.part]
  if (!options?.length) return null
  const [place, doing] = options[hash(`${time.day}:${time.part}:${slug}`) % options.length]
  return { place, doing }
}

/** A real person is not the same every day. Told to the model, never shown. */
const MOODS = [
  'slept badly and it shows', 'in a suspiciously good mood', 'a bit restless, wants to be doing something', 'quieter than usual', 'easily distracted today', 'feeling generous', 'stuck on one small annoying thing',
  'in the mood to argue about nothing', 'sentimental, for no good reason', 'hungry and thinking about it', 'proud of something small', 'wants gossip', 'a little lonely and would not admit it', 'very sure of themselves today',
  'full of questions', 'trying a new habit, badly', 'behind on everything', 'calm, properly calm', 'cannot get a song out of their head', 'nursing a grudge about something tiny',
] as const
export const moodOf = (slug: string, time: TownTime) => MOODS[hash(`mood:${time.day}:${time.part}:${slug}`) % MOODS.length]
/** What they usually do, as an example of what they are like. */
export const habitsOf = (slug: string): Routine | undefined => ROUTINES[slug]

/** One small thing a day that everybody has to live with. A month goes by before one comes round again. */
const EVENTS = [
  'the power is out on the harbour side, on and off', 'the morning ferry did not come, and nobody knows why', 'someone painted the clock tower door pink overnight', 'a very confident goat is loose in the middle of town', 'a crate of three hundred lemons washed up at the harbour',
  'the town’s only cash machine is giving everyone fives', 'all the clocks in town disagree by eleven minutes', 'a film crew is said to be coming, and everybody is pretending not to care', 'there is a wedding party from the mainland, and they have lost the groom', 'the Corner Shop has run out of coffee',
  'an anonymous love letter was found on the night bus', 'the water is off until late in the afternoon', 'a seagull has been stealing exactly one shoe from each doorstep', 'the radio tower keeps picking up someone else’s phone call', 'it is the annual pie contest, and last year has not been forgiven',
  'a stranger paid everyone’s tab last night and left no name', 'the bus is running backwards along its route', 'someone left a grand piano in the middle of the park', 'the bakery on the mainland sent forty cakes with the wrong name on them', 'a flock of parakeets has moved into the library roof',
  'there is a rumour that the town is getting a second bus', 'every streetlight came on at noon', 'the harbour smells strongly of cinnamon and no one can explain it', 'the lost property box has been put out, and everything has to go today', 'a message in a bottle turned up, and it is addressed to the bus driver',
  'the phone lines are down, so people have to go and find each other', 'somebody is leaving small paper boats on windowsills', 'the town choir is one voice short and asking everyone', 'a street in the middle of town is closed for a hole nobody ordered', 'it is swap day, and people are carrying things they want rid of', 'the lighthouse on the next island has started blinking in a pattern',
] as const
export const eventOf = (day: string) => EVENTS[(((Date.parse(`${day}T12:00:00Z`) / 86_400_000) | 0) * 7) % EVENTS.length]

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const PART_WORDS: Record<Part, string> = { morning: 'morning', day: 'afternoon', evening: 'evening', night: 'night' }
/** "Friday evening" */
export const spoken = (time: TownTime) => `${DAYS[time.weekday]} ${PART_WORDS[time.part]}`

export type Weather = 'clear' | 'cloudy' | 'light rain' | 'heavy rain' | 'fog' | 'windy'
const SKIES: readonly Weather[] = ['clear', 'clear', 'clear', 'cloudy', 'cloudy', 'light rain', 'light rain', 'heavy rain', 'fog', 'windy']
export const weatherIn = (time: TownTime): Weather => SKIES[hash(`sky:${time.day}:${time.part}`) % SKIES.length]
