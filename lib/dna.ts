/**
 * What someone is made of. Every part is picked from a list here, by tapping, and nothing can be
 * typed. That is what makes it safe to let anyone create people: nobody can ask for a real person,
 * and there is no way to ask for anybody under 18.
 *
 * Shared by server and browser. The server checks every pick again.
 */
import { VIBES, type GenderId, type IntentId, type VibeId } from '@/lib/taste'
import type { PlaceId } from '@/lib/town'

type Option = { id: string; label: string }

/**
 * `drawn` is what the image model is told. These models draw people younger than they are asked to,
 * so the youngest are asked for a few years older. Nobody here may look like a teenager.
 */
export const AGES = [
  { id: '18-22', label: '18–22', from: 18, to: 22, drawn: 'mid twenties' },
  { id: '23-29', label: '23–29', from: 23, to: 29, drawn: 'late twenties' },
  { id: '30-39', label: '30–39', from: 30, to: 39, drawn: 'mid thirties' },
  { id: '40-49', label: '40–49', from: 40, to: 49, drawn: 'mid forties' },
  { id: '50-65', label: '50–65', from: 50, to: 65, drawn: 'late fifties' },
] as const
export const ADULT = 18

export const ROOTS = [
  { id: 'south-asian', label: 'South Asian' },
  { id: 'east-asian', label: 'East Asian' },
  { id: 'southeast-asian', label: 'Southeast Asian' },
  { id: 'black', label: 'Black' },
  { id: 'white', label: 'White' },
  { id: 'latin', label: 'Latin American' },
  { id: 'middle-eastern', label: 'Middle Eastern' },
  { id: 'pacific', label: 'Pacific Islander' },
  { id: 'mixed', label: 'Mixed' },
] as const satisfies readonly Option[]

/** `look` takes a colour where it says so. */
export const HAIR = [
  { id: 'cropped', label: 'Cropped', look: 'cropped {colour} hair' },
  { id: 'messy', label: 'Short and messy', look: 'short messy {colour} hair' },
  { id: 'bob', label: 'Bob', look: 'a chin-length {colour} bob' },
  { id: 'long', label: 'Long and straight', look: 'long straight {colour} hair' },
  { id: 'waves', label: 'Long and wavy', look: 'long wavy {colour} hair' },
  { id: 'curls', label: 'Big curls', look: 'a full head of {colour} curls' },
  { id: 'braids', label: 'Box braids', look: 'long {colour} box braids' },
  { id: 'locs', label: 'Locs', look: 'shoulder-length {colour} locs' },
  { id: 'bun', label: 'Tied up', look: '{colour} hair tied up in a loose bun' },
  { id: 'shaved', label: 'Shaved', look: 'a shaved head' },
  { id: 'hijab', label: 'Hijab', look: 'a neat plain hijab covering the hair' },
  { id: 'turban', label: 'Turban', look: 'a neatly tied turban' },
] as const satisfies readonly (Option & { look: string })[]
export const COLOURS = [
  { id: 'black', label: 'Black' },
  { id: 'brown', label: 'Brown' },
  { id: 'blond', label: 'Blond' },
  { id: 'red', label: 'Red' },
  { id: 'silver', label: 'Silver' },
  { id: 'pink', label: 'Pink' },
  { id: 'blue', label: 'Blue' },
] as const satisfies readonly Option[]
export const hasColour = (hair: Dna['hair']) => HAIR.find(({ id }) => id === hair)!.look.includes('{colour}')

export const DETAILS = [
  { id: 'glasses', label: 'Glasses', look: 'thin metal glasses' },
  { id: 'freckles', label: 'Freckles', look: 'freckles' },
  { id: 'beard', label: 'Beard', look: 'a full beard' },
  { id: 'stubble', label: 'Stubble', look: 'heavy stubble' },
  { id: 'nose-ring', label: 'Nose ring', look: 'a small nose ring' },
  { id: 'dimples', label: 'Dimples', look: 'deep dimples' },
  { id: 'strong-brows', label: 'Strong brows', look: 'strong dark eyebrows' },
  { id: 'round-face', label: 'Round face', look: 'a broad round adult face' },
  { id: 'sharp-face', label: 'Sharp face', look: 'a sharp angular adult face' },
  { id: 'big-build', label: 'Big build', look: 'a big solid build' },
  { id: 'hearing-aid', label: 'Hearing aid', look: 'a hearing aid behind one ear' },
  { id: 'scar', label: 'Brow scar', look: 'a small scar through one eyebrow' },
] as const satisfies readonly (Option & { look: string })[]

/** Every one of them closes at the neck. It is what the image model wears them by. */
export const STYLES = [
  { id: 'street', label: 'Streetwear', look: 'a zipped-up dark windbreaker over a grey hoodie' },
  { id: 'cosy', label: 'Cosy knits', look: 'a chunky oatmeal roll-neck jumper' },
  { id: 'sharp', label: 'Sharp', look: 'a white shirt buttoned to the collar under a dark blazer' },
  { id: 'sporty', label: 'Sporty', look: 'a track jacket zipped up to a high closed collar' },
  { id: 'vintage', label: 'Vintage', look: 'a buttoned-up brown corduroy jacket and a patterned neck scarf' },
  { id: 'black', label: 'All black', look: 'a black roll-neck under a black denim jacket' },
  { id: 'paint', label: 'Work clothes', look: 'a paint-marked canvas work jacket zipped up to the neck' },
  { id: 'bright', label: 'Loud colours', look: 'a bright patterned shirt buttoned to the collar under a colour-block jacket' },
] as const satisfies readonly (Option & { look: string })[]

/** `is` finishes "They…". `shot` is where their first picture is taken. */
export const JOBS = [
  { id: 'barista', label: 'Barista', is: 'work the coffee machine at Second Cup', place: 'cafe', shot: 'behind the counter of a small coffee shop, steam and cups behind' },
  { id: 'baker', label: 'Baker', is: 'bake everything Second Cup sells, starting at four in the morning', place: 'cafe', shot: 'in a small bakery kitchen with flour on the counter and trays of bread behind' },
  { id: 'game-dev', label: 'Game developer', is: 'are building a small video game alone, mostly from one table at Second Cup', place: 'cafe', shot: 'at a cafe table behind an open laptop covered in stickers' },
  { id: 'coach', label: 'Gym coach', is: 'coach people at The Shed, a gym in an old boat shed', place: 'gym', shot: 'in a small gritty gym with racks of weights behind' },
  { id: 'nurse', label: 'Nurse', is: 'work nights as a nurse at the town clinic by The Clock', place: 'clock', shot: 'outdoors on a quiet town square just after a night shift, early light' },
  { id: 'busker', label: 'Musician', is: 'play guitar under The Clock and write songs nobody has heard yet', place: 'clock', shot: 'on a town square with a guitar strap over one shoulder' },
  { id: 'skater', label: 'Skater', is: 'fix and paint skateboards, and look after The Bowl', place: 'bowl', shot: 'at a concrete skate bowl covered in paint, trees behind' },
  { id: 'painter', label: 'Mural painter', is: 'paint the murals around town, usually up a ladder', place: 'bowl', shot: 'in front of a half-finished mural on a brick wall' },
  { id: 'mechanic', label: 'Mechanic', is: 'keep the old buses running at the depot', place: 'depot', shot: 'in a bus depot workshop with an engine open behind' },
  { id: 'gardener', label: 'Gardener', is: 'look after Riverside Park, including the bits nobody notices', place: 'park', shot: 'in a riverside park with old trees and a wheelbarrow behind' },
  { id: 'vet', label: 'Vet', is: 'are the town vet, on call for everything with fur, feathers or a shell', place: 'park', shot: 'on a park path with a scruffy dog sitting beside' },
  { id: 'florist', label: 'Florist', is: 'do the flowers at Still Alive', place: 'plants', shot: 'in a plant shop crowded with ferns and buckets of flowers' },
  { id: 'photographer', label: 'Photographer', is: 'take photographs of ordinary people and print them by hand', place: 'clock', shot: 'on an old street corner with a camera hanging from the neck' },
  { id: 'writer', label: 'Writer', is: 'are writing a novel in a corner of the Star Library', place: 'library', shot: 'at a library desk with a tall pile of books' },
  { id: 'tutor', label: 'Language tutor', is: 'teach grown-ups languages at the Star Library, badly behaved ones included', place: 'library', shot: 'in an old library in front of tall shelves' },
  { id: 'scientist', label: 'Scientist', is: 'measure the weather and the sky from The Dome', place: 'dome', shot: 'beside a large telescope inside an observatory' },
] as const satisfies readonly (Option & { is: string; place: PlaceId; shot: string })[]

export const NATURES = [
  { id: 'funny', label: 'Funny' },
  { id: 'gentle', label: 'Gentle' },
  { id: 'blunt', label: 'Blunt' },
  { id: 'curious', label: 'Curious' },
  { id: 'hype', label: 'Hypes you up' },
  { id: 'calm', label: 'Calm' },
  { id: 'chaotic', label: 'Chaotic' },
  { id: 'deep', label: 'Deep' },
  { id: 'nerdy', label: 'Nerdy' },
  { id: 'dreamy', label: 'Dreamy' },
  { id: 'loyal', label: 'Loyal' },
  { id: 'sarcastic', label: 'Sarcastic' },
  { id: 'fearless', label: 'Fearless' },
  { id: 'shy', label: 'A little shy' },
] as const satisfies readonly Option[]

export const TALKS = [
  { id: 'dry', label: 'Short and dry', how: 'Few words, dry, and funnier for it. Never explains a joke.' },
  { id: 'quick', label: 'Quick, all lowercase', how: 'Fast, lowercase, a little messy. Thinks while typing.' },
  { id: 'warm', label: 'Warm and direct', how: 'Says the kind thing plainly. No small talk for its own sake.' },
  { id: 'stories', label: 'Tells stories', how: 'Everything reminds them of something that happened. Gets to the point eventually, and it is worth it.' },
  { id: 'questions', label: 'Asks good questions', how: 'Really wants to know. Asks one precise question at a time and remembers the answer.' },
  { id: 'dramatic', label: 'Dramatic', how: 'Small things are enormous. Delivers a cold cup of tea like a tragedy, and knows it.' },
] as const satisfies readonly (Option & { how: string })[]

export const ROLES = [
  { id: 'friend', label: 'An easy friend', how: 'easy company, no agenda' },
  { id: 'listener', label: 'Someone who listens', how: 'the one who notices how they really are, and lets them talk' },
  { id: 'push', label: 'Someone who pushes me', how: 'the one who believes in them and will not let them off the hook' },
  { id: 'trouble', label: 'A partner in crime', how: 'the one with the bad idea that turns out to be a good evening' },
  { id: 'debate', label: 'Someone to argue with', how: 'the one who disagrees for fun and changes their mind when they lose' },
  { id: 'teacher', label: 'Someone to learn from', how: 'the one who shows them something new every time' },
] as const satisfies readonly (Option & { how: string })[]

const NAMES: Record<GenderId, readonly string[]> = {
  WOMAN: ['Anika', 'Bruna', 'Carmen', 'Dalia', 'Esme', 'Farah', 'Greta', 'Hana', 'Imogen', 'Jia', 'Keira', 'Lena', 'Maren', 'Nia', 'Opal', 'Petra', 'Reem', 'Saoirse', 'Talia', 'Uma', 'Vera', 'Willa', 'Yara', 'Zofia', 'Adaeze', 'Camila', 'Freya', 'Ivy', 'Leilani', 'Marguerite'],
  MAN: ['Arjun', 'Bastian', 'Caleb', 'Diego', 'Emeka', 'Finn', 'Gabriel', 'Hugo', 'Idris', 'Jae', 'Kofi', 'Lorenzo', 'Malik', 'Nico', 'Otis', 'Pavel', 'Rohan', 'Silas', 'Tariq', 'Umar', 'Viktor', 'Wes', 'Yusuf', 'Zane', 'Andre', 'Callum', 'Haru', 'Joaquin', 'Mateus', 'Tane'],
  NON_BINARY: ['Avery', 'Briar', 'Cove', 'Dara', 'Ellis', 'Fable', 'Gale', 'Harlow', 'Indigo', 'Jules', 'Kit', 'Lake', 'Marlowe', 'Nico', 'Onyx', 'Phoenix', 'Quill', 'Rowan', 'Sage', 'Tatum', 'Vesper', 'Winter', 'Yael', 'Zephyr'],
}
export const namesFor = (gender: GenderId) => NAMES[gender]
/** Names that suggest where someone's family is from. Only for suggestions: anyone may be called anything. */
const NAME_ROOTS: Partial<Record<string, readonly Dna['roots'][]>> = {
  Anika: ['south-asian'], Arjun: ['south-asian'], Rohan: ['south-asian'], Uma: ['south-asian'],
  Hana: ['east-asian', 'middle-eastern'], Jia: ['east-asian'], Jae: ['east-asian'], Haru: ['east-asian'],
  Adaeze: ['black'], Emeka: ['black'], Kofi: ['black'], Nia: ['black'], Idris: ['black', 'middle-eastern'], Malik: ['black', 'middle-eastern'],
  Bruna: ['latin'], Camila: ['latin'], Carmen: ['latin'], Diego: ['latin'], Joaquin: ['latin'], Mateus: ['latin'], Lorenzo: ['latin', 'white'],
  Dalia: ['middle-eastern'], Farah: ['middle-eastern', 'south-asian'], Reem: ['middle-eastern'], Tariq: ['middle-eastern', 'south-asian'], Umar: ['middle-eastern', 'south-asian', 'black'], Yusuf: ['middle-eastern', 'black'], Yara: ['middle-eastern', 'latin'],
  Leilani: ['pacific'], Tane: ['pacific'],
  Greta: ['white'], Maren: ['white'], Petra: ['white'], Saoirse: ['white'], Zofia: ['white'], Freya: ['white'], Willa: ['white', 'black'], Marguerite: ['white', 'black'], Bastian: ['white'], Pavel: ['white'], Viktor: ['white'], Callum: ['white'], Wes: ['white', 'black'],
}
export const likelyNames = (gender: GenderId, roots: Dna['roots']) => namesFor(gender).filter((name) => roots === 'mixed' || (NAME_ROOTS[name]?.includes(roots) ?? true))

export type Dna = {
  twin: boolean
  age: (typeof AGES)[number]['id']
  gender: GenderId
  roots: (typeof ROOTS)[number]['id']
  hair: (typeof HAIR)[number]['id']
  colour: (typeof COLOURS)[number]['id']
  details: (typeof DETAILS)[number]['id'][]
  style: (typeof STYLES)[number]['id']
  job: (typeof JOBS)[number]['id']
  natures: (typeof NATURES)[number]['id'][]
  talk: (typeof TALKS)[number]['id']
  role: (typeof ROLES)[number]['id']
  vibes: VibeId[]
  name: string
}
/** How many of each can be picked. */
export const MOST = { details: 2, natures: 3, vibes: 4 } as const


/** Null unless every single part is one of ours and they fit together. */
export function toDna(value: unknown): Dna | null {
  if (typeof value !== 'object' || value === null) return null
  const raw = value as Record<string, unknown>
  const one = <T extends string>(options: readonly { id: T }[], picked: unknown) => options.find(({ id }) => id === picked)?.id
  const some = <T extends string>(options: readonly { id: T }[], picked: unknown, most: number): T[] | undefined => {
    if (!Array.isArray(picked) || picked.length > most) return undefined
    const found = options.filter(({ id }) => picked.includes(id)).map(({ id }) => id)
    return found.length === picked.length ? found : undefined
  }
  const gender = (['WOMAN', 'MAN', 'NON_BINARY'] as const).find((id) => id === raw.gender)
  const age = one(AGES, raw.age)
  if (!gender || !age || typeof raw.twin !== 'boolean') return null
  const dna = {
    twin: raw.twin,
    age,
    gender,
    roots: one(ROOTS, raw.roots),
    hair: one(HAIR, raw.hair),
    colour: one(COLOURS, raw.colour),
    details: some(DETAILS, raw.details, MOST.details),
    style: one(STYLES, raw.style),
    job: one(JOBS, raw.job),
    natures: some(NATURES, raw.natures, MOST.natures),
    talk: one(TALKS, raw.talk),
    role: one(ROLES, raw.role),
    vibes: some(VIBES, raw.vibes, MOST.vibes),
    name: namesFor(gender).find((name) => name === raw.name),
  }
  return Object.values(dna).every((part) => part !== undefined) && dna.natures!.length > 0 ? (dna as Dna) : null
}

export type Random = () => number
export const pickOne = <T>(list: readonly T[], random: Random): T => list[Math.floor(random() * list.length)]
export function pickSome<T>(list: readonly T[], count: number, random: Random): T[] {
  const left = [...list]
  return Array.from({ length: Math.min(count, left.length) }, () => left.splice(Math.floor(random() * left.length), 1)[0])
}

/** Fills in everything that is not in `fixed`. */
export function randomDna(fixed: Partial<Dna> = {}, random: Random = Math.random, taken: readonly string[] = []): Dna {
  const age = fixed.age ?? pickOne(['18-22', '23-29', '23-29', '30-39', '40-49'] as const, random)
  const gender = fixed.gender ?? pickOne(['WOMAN', 'WOMAN', 'MAN', 'MAN', 'NON_BINARY'] as const, random)
  const roots = fixed.roots ?? pickOne(ROOTS, random).id
  const older = age === '50-65'
  const likely = likelyNames(gender, roots)
  const free = likely.filter((name) => !taken.includes(name))
  return {
    twin: false,
    roots,
    hair: pickOne(HAIR.filter(({ id }) => !['hijab', 'turban', 'braids', 'locs'].includes(id) || (roots === 'black' && ['braids', 'locs'].includes(id))), random).id,
    colour: older ? 'silver' : pickOne(['white', 'mixed'].includes(roots) ? (['black', 'brown', 'brown', 'blond', 'red'] as const) : (['black', 'black', 'black', 'brown', 'pink'] as const), random),
    details: pickSome(DETAILS.filter(({ id }) => gender === 'MAN' || !['beard', 'stubble'].includes(id)), 1, random).map(({ id }) => id),
    style: pickOne(STYLES, random).id,
    job: pickOne(JOBS, random).id,
    natures: pickSome(NATURES, 2, random).map(({ id }) => id),
    talk: pickOne(TALKS, random).id,
    role: pickOne(ROLES, random).id,
    vibes: pickSome(VIBES, 3, random).map(({ id }) => id),
    name: pickOne(free.length ? free : likely, random),
    ...fixed,
    age,
    gender,
  }
}

export const labelOf = <T extends string>(options: readonly { id: T; label: string }[], id: T) => options.find((option) => option.id === id)!.label

const PEOPLE: Record<GenderId, string> = { WOMAN: 'woman', MAN: 'man', NON_BINARY: 'androgynous person' }
const THEIR: Record<GenderId, string> = { WOMAN: 'her', MAN: 'his', NON_BINARY: 'their' }

/** All an image model ever hears about them. */
export function lookOf(dna: Dna): string {
  const from = <T extends { id: string; look: string }>(options: readonly T[], id: string) => options.find((option) => option.id === id)!.look
  const roots = labelOf(ROOTS, dna.roots)
  const who = dna.roots === 'mixed' ? `mixed-heritage ${PEOPLE[dna.gender]}` : `${roots} ${PEOPLE[dna.gender]}`
  const features = [from(HAIR, dna.hair).replace('{colour}', dna.colour), ...dna.details.map((id) => from(DETAILS, id))]
  const drawn = AGES.find(({ id }) => id === dna.age)!.drawn
  const article = /^[aeiou]/i.test(who) ? 'an' : 'a'
  return `${article} ${who} in ${THEIR[dna.gender]} ${drawn} with ${features.length > 1 ? `${features.slice(0, -1).join(', ')} and ${features.at(-1)}` : features[0]}, wearing ${from(STYLES, dna.style)}`
}

/** What they are good company for, going by what they are like. */
export const intentsOf = ({ role, natures }: Pick<Dna, 'role' | 'natures'>): IntentId[] => [
  'company',
  ...(natures.some((nature) => nature === 'funny' || nature === 'sarcastic' || nature === 'chaotic') ? (['laugh'] as const) : []),
  ...(role === 'teacher' || natures.includes('nerdy') || natures.includes('curious') ? (['learn'] as const) : []),
]

/** Their age in years. Never under 18. */
export function yearsOf(dna: Pick<Dna, 'age'>, random: Random = Math.random): number {
  const { from, to } = AGES.find(({ id }) => id === dna.age)!
  const least = Math.max(from, ADULT)
  return least + Math.floor(random() * (to - least + 1))
}
