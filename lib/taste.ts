/** What someone tells us about themselves. Fixed choices only, so it is safe to put in a prompt. */

export const GENDERS = ['WOMAN', 'MAN', 'NON_BINARY'] as const
export type GenderId = (typeof GENDERS)[number]

export const INTENTS = [
  { id: 'company', label: 'Someone to talk to' },
  { id: 'laugh', label: 'A laugh' },
  { id: 'reading', label: 'Astrology and tarot' },
  { id: 'learn', label: 'Something new' },
] as const
export type IntentId = (typeof INTENTS)[number]['id']
export const INTENT_IDS = INTENTS.map((intent) => intent.id) as [IntentId, ...IntentId[]]

type Vibe = { id: string; label: string }
export const VIBES = [
  { id: 'music', label: 'Music' },
  { id: 'films', label: 'Films' },
  { id: 'food', label: 'Food' },
  { id: 'gaming', label: 'Gaming' },
  { id: 'fitness', label: 'Fitness' },
  { id: 'books', label: 'Books' },
  { id: 'art', label: 'Art' },
  { id: 'travel', label: 'Travel' },
  { id: 'nature', label: 'Plants and nature' },
  { id: 'pets', label: 'Pets' },
  { id: 'sport', label: 'Sport' },
  { id: 'astrology', label: 'Astrology' },
  { id: 'tarot', label: 'Tarot' },
  { id: 'space', label: 'Space' },
  { id: 'dreams', label: 'Dreams' },
  { id: 'late-nights', label: 'Late nights' },
  { id: 'banter', label: 'Banter' },
  { id: 'comfort', label: 'Comfort' },
  { id: 'mystery', label: 'Mystery' },
  { id: 'chaos', label: 'Chaos' },
] as const satisfies readonly Vibe[]
export type VibeId = (typeof VIBES)[number]['id']
export const VIBE_IDS = VIBES.map((vibe) => vibe.id) as [VibeId, ...VibeId[]]

export type Taste = {
  intents: IntentId[]
  /** Null: never said. Only asked in your Profile. */
  gender: GenderId | null
  /** Who they want to hang out with. Comes first everywhere. Empty: everyone. */
  meets: GenderId[]
  vibes: VibeId[]
}
export const NO_TASTE: Taste = { intents: [], gender: null, meets: [], vibes: [] }

/** Reads stored values, dropping anything no longer on offer. */
export function toTaste(value: unknown): Taste | null {
  if (typeof value !== 'object' || value === null) return null
  const { intents, gender, meets, vibes } = value as Record<string, unknown>
  const only = <T extends string>(allowed: readonly T[], list: unknown): T[] => (Array.isArray(list) ? allowed.filter((item) => list.includes(item)) : [])
  return {
    intents: only(INTENT_IDS, intents),
    gender: GENDERS.find((item) => item === gender) ?? null,
    meets: only(GENDERS, meets),
    vibes: only(VIBE_IDS, vibes),
  }
}

type Described = { gender: GenderId; intents: readonly string[]; vibes: readonly string[] }

/** Who they want around first, then what they came for, then how much they share. */
export function tasteScore(spirit: Described, taste: Taste | null) {
  if (!taste) return 0
  const shared = (theirs: readonly string[], ours: readonly string[]) => ours.filter((item) => theirs.includes(item)).length
  return (taste.meets.includes(spirit.gender) ? 50 : 0) + shared(spirit.intents, taste.intents) * 10 + shared(spirit.vibes, taste.vibes)
}
