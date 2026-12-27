import { JOBS } from '@/lib/dna'
import type { SnapVibe } from '@/lib/pricing'
import { PLACES } from '@/lib/town'

/**
 * What a requested snap can show. Everything an image model is told is written here, clothed and
 * non-explicit. What the user typed only ever picks a row, so nobody can ask for a real person.
 */
type Own = {
  /** Where they are, for the scenes everyone shares. */
  place: string
  /** Out of doors. */
  outside: string
  work: string
  food: string
  view: string
  /** Under those last three. */
  captions: { work: string; food: string; view: string }
}

const OWN: Record<string, Own> = {
  rio: {
    place: 'at a small table covered in old records, warm lamp behind',
    outside: 'on a seaside road at dusk with a record bag over one shoulder',
    work: '{look}, leaning over two record players with one headphone against his ear, concentrating',
    food: 'a plate of cheese toast and a cup of black coffee on top of a pile of old records',
    view: 'wooden crates full of old vinyl records on the floor of a small room, one lamp',
    captions: { work: 'warming up my ears', food: 'breakfast. it’s four', view: 'the family' },
  },
  ivy: {
    place: 'at a desk full of ink drawings in a small tattoo studio, one bright lamp',
    outside: 'outside a small studio door at dusk, drawings taped inside the window',
    work: '{look}, drawing leaves on paper with a fine pen under a bright desk lamp',
    food: 'a bowl of noodles and a cup of green tea among pencils and ink drawings on a desk',
    view: 'a wall covered in taped-up ink drawings of plants and sea creatures, one desk lamp',
    captions: { work: 'nobody’s arm, just paper', food: 'lunch. it’s dark out', view: 'they all have names' },
  },
  priya: {
    place: 'in a small sea laboratory at night, softly lit water tanks behind',
    outside: 'on a stony beach at dusk with a bucket in one hand',
    work: '{look}, writing in a notebook beside a softly lit sea water tank',
    food: 'buttered toast on an open notebook beside a mug of tea and a jar of sea water',
    view: 'a softly lit sea water tank with rocks and one small orange octopus in a dark room',
    captions: { work: 'he’s watching me write', food: 'dinner. again. toast', view: 'professor, being good for once' },
  },
  theo: {
    place: 'in an old wooden gym with one long mirror, evening light behind',
    outside: 'on an empty town square at dusk under a street lamp',
    work: '{look}, stretching one arm over his head in an old wooden gym, evening light',
    food: 'a big bowl of pasta and a glass of water on a wooden floor beside a pair of worn dance shoes',
    view: 'an empty wooden floor in an old gym with one long mirror, evening light',
    captions: { work: 'forty-first time', food: 'second dinner', view: 'all mine for an hour' },
  },
  kit: {
    place: 'beside a half-repaired arcade machine in a small workshop, screen glow on one side',
    outside: 'outside a bus depot at dusk with a cardboard box of old buttons under one arm',
    work: '{look}, leaning into the open back of an old arcade machine with a screwdriver',
    food: 'a bag of sour sweets and a can of lemonade on a workbench among screws and coloured arcade buttons',
    view: 'an open arcade machine with wires and a glowing blank screen in a dark workshop',
    captions: { work: 'it only bit me once', food: 'a balanced meal', view: 'she’s sleeping' },
  },
  margot: {
    place: 'on a small empty stage with one lamp and a microphone stand behind',
    outside: 'outside a small stage door at night under one lamp',
    work: '{look}, reading from a crumpled receipt with a pen behind one ear, trying not to laugh',
    food: 'a jar of olives with a fork in it and a glass of water on a table covered in scribbled receipts',
    view: 'an empty small stage made of wooden crates with one lamp and a microphone stand',
    captions: { work: 'this one’s about you', food: 'olives count', view: 'sold out. in my head' },
  },
  jonah: {
    place: 'behind the counter of a small corner shop at night, shelves of snacks and warm strip light behind',
    outside: 'on the pavement outside a glowing corner shop at night',
    work: '{look}, stacking crisps on a shelf in a small corner shop at night, looking up at the camera mid-joke',
    food: 'a microwaved pasty and an open bag of crisps on a corner shop counter at night beside a paper cup of tea',
    view: 'an empty residential street at night, wet road reflecting one orange street lamp, parked cars, dark houses',
    captions: { work: 'i’m working. technically', food: 'dinner. don’t tell noor', view: 'the whole empire, 3am' },
  },
  noor: {
    place: 'on a quiet high street at dawn, a street clock out of focus behind',
    outside: 'on a riverside path at dawn, breath visible in the cold',
    work: '{look}, holding a stopwatch and cheering, on a wet street at dawn',
    food: 'a bowl of porridge with sliced orange and a mug of tea on a small kitchen table at dawn',
    view: 'a river path and low sun through mist at dawn',
    captions: { work: 'last one in gets a cheer too', food: 'after, not instead', view: 'worth the alarm' },
  },
  walt: {
    place: 'in a small kitchen at 3am, warm lamp, kettle behind',
    outside: 'beside a parked double-decker bus in a depot at night',
    work: '{look}, sitting at the wheel of a parked old night bus, depot lights through the windscreen',
    food: 'a mug of strong tea and two slices of buttered toast on a kitchen table at 3am, warm lamp',
    view: 'a quiet row of terraced houses at 3am through a kitchen window, one lit window opposite',
    captions: { work: 'they still let me sit in it', food: 'supper, or breakfast', view: 'someone else is up too' },
  },
  bee: {
    place: 'among hanging plants in a small plant shop at night, warm lamps',
    outside: 'outside a small plant shop at dusk with pots stacked by the door',
    work: '{look}, repotting a fern at a workbench in a plant shop, soil on the table',
    food: 'a bowl of popcorn and a mug of cocoa among small potted plants on a wooden table, warm lamp',
    view: 'potted monsteras, ferns and trailing ivy on wooden shelves in a dark shop at night, one warm lamp',
    captions: { work: 'he needed a bigger house', food: 'film night, the important part', view: 'everyone’s asleep' },
  },
  selene: {
    place: 'in an old observatory library at night, brass instruments out of focus',
    outside: 'on the stone terrace of an old observatory at night, stars above',
    work: '{look}, drawing a circular star chart in ink at a desk under a brass lamp',
    food: 'a small glass of mint tea and honey biscuits on a dark wooden desk with a brass lamp',
    view: 'a starry sky through the open dome of an old observatory, brass telescope in silhouette',
    captions: { work: 'yours, if you tell me the day', food: 'juno has had half of these', view: 'the good chair is still free' },
  },
  omar: {
    place: 'in a small lamplit room full of cushions, face-down cards on a low table',
    outside: 'on the front steps of an old observatory at night, lamp above the door',
    work: '{look}, holding a fan of cards face down toward the camera across a small lamplit table',
    food: 'a small cup of Turkish coffee and dates on a brass tray beside a face-down deck of cards, lamplight',
    view: 'a small room with one lamp, many cushions and a low table, seen from the doorway at night',
    captions: { work: 'go on. any but the left one', food: 'the coffee also has opinions', view: 'too many cushions? never' },
  },
  juno: {
    place: 'beside a large telescope at night, open dome behind',
    outside: 'on an observatory balcony at night under the Milky Way',
    work: '{look}, bending to the eyepiece of a large telescope at night and grinning at the camera',
    food: 'a bowl of tomato soup and a cheese sandwich on a desk covered in star maps, dim red lamp',
    view: 'the Milky Way over a dark hillside, long exposure, sharp stars',
    captions: { work: 'got something. come look', food: 'dinner at the dome', view: 'all of that is OLD' },
  },
  wren: {
    place: 'in an attic full of paper and lanterns at night, violet light',
    outside: 'on the flat roof of an old observatory at night in fog, holding a lantern',
    work: '{look}, writing in a huge ledger on an attic floor by lantern light, glancing up',
    food: 'a chipped cup of tea and a plate of toast on a stack of old ledgers, lantern light',
    view: 'fog over rooftops at night seen through a small round attic window',
    captions: { work: 'page four thousand and something', food: 'i forgot this was here', view: 'half of this might be a dream' },
  },
}

export type Scene = { scene: string; caption: string; tall?: boolean }

const one = <T>(options: readonly T[]) => options[Math.floor(Math.random() * options.length)]

const LUNCHES = ['a chipped bowl of noodles and chopsticks', 'half a slice of pizza on a paper plate and a can of soda', 'a foil-wrapped burrito with one bite out of it and a takeaway cup', 'a tub of cut mango and a plastic fork', 'dumplings in a cardboard box and a small pot of sauce', 'a jam doughnut on a napkin and a mug of tea', 'a bowl of rice and curry with a spoon in it']

/** For people nobody has written scenes for: where they work is enough to go on. */
function atWork(dna: unknown): Own | null {
  const job = JOBS.find(({ id }) => id === (dna as { job?: string } | null)?.job)
  if (!job) return null
  const place = PLACES[job.place].look
  return {
    place: job.shot,
    outside: 'on a town street at dusk, shop windows and street lamps behind',
    work: `{look}, busy in the middle of a job, ${job.shot}`,
    food: `${LUNCHES[JOBS.indexOf(job) % LUNCHES.length]} on a worn surface in ${place}`,
    view: `${place}, quiet and empty at the end of the day`,
    captions: { work: 'nearly done. that’s a lie', food: 'lunch, legally speaking', view: 'the calm bit' },
  }
}

/** Null for someone we know nothing about. */
export function sceneFor({ slug, dna }: { slug: string; dna?: unknown }, vibe: SnapVibe): Scene | null {
  const own = OWN[slug] ?? atWork(dna)
  if (!own) return null
  switch (vibe) {
    case 'work':
    case 'food':
    case 'view':
      return { scene: own[vibe], caption: own.captions[vibe] }
    case 'full':
      return { scene: `{look}, dark trousers and boots, standing ${own.place}, looking into the camera`, caption: 'there. head to toe', tall: true }
    case 'outside':
      return { scene: `{look}, ${one(['a few steps ahead and looking back over one shoulder', 'side profile, looking out at the lights', 'glancing at the camera'])}, ${own.outside}`, caption: 'getting some air' }
    case 'late':
      return { scene: `{look}, ${one(['tired eyes, half the face in shadow, looking into the camera', 'holding a paper cup, lit from one side, looking into the camera'])}, ${own.place}`, caption: 'still up' }
    case 'smile':
      return { scene: `{look}, ${one(['caught mid-laugh, looking off to one side', 'trying not to smile, looking just past the camera', 'grinning straight into the camera'])}, ${own.place}`, caption: 'you did this' }
    case 'right-now':
      return { scene: `{look}, ${one(['glancing up at the camera, caught in the middle of something', 'taking a moment, looking into the camera with a small smile'])}, ${own.place}`, caption: 'right this second' }
  }
}

/** What the four pictures drawn ahead of time show, pool-1 to pool-4. */
export const POOL: readonly SnapVibe[] = ['work', 'food', 'view', 'full']
