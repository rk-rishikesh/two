import type { DeckId } from '../lib/cards'
import type { ChatFormat, District } from '../lib/generated/prisma/enums'
import type { GenderId, IntentId, VibeId } from '../lib/taste'
import type { Dna } from '../lib/dna'
import type { Routine } from '../lib/town'
import { crowdByDay } from './crowd'
import { newcomers } from './newcomers'
import { townsfolk } from './townsfolk'

/**
 * The seed cast. Every Spirit is fictional and an adult. `pnpm db:seed` upserts by slug, so
 * editing here and reseeding updates a live catalogue without touching matches or messages.
 */
export type SeedSpirit = {
  slug: string
  name: string
  age: number
  gender: GenderId
  tagline: string
  district: District
  /** Shown on the card. */
  vibeTags: string[]
  /** What they are matched on. */
  vibes: VibeId[]
  /** What they are good company for. */
  intents: IntentId[]
  /** Which screen their chat opens in. */
  format: ChatFormat
  /** For CARDS. */
  deck?: DeckId
  quickReplies: string[]
  accent: string
  accentAlt: string
  /** Discover card caption. */
  caption: string
  storyCaption: string
  /** The first thing they text you, when nobody can write a fresh one. */
  greeting: string
  /** About three seconds when spoken. */
  voiceLine: string
  voicePitch: number
  voiceRate: number
  /**
   * What an image model is told. Specific, because it is all that keeps a face the same from one
   * picture to the next. The youngest are asked for a few years older than they are: these
   * models draw people younger than they are told to, and everyone here has to look like an adult.
   */
  look: string
  mapX: number
  mapY: number
  systemPrompt: string
  /** For people made from picks, see lib/dna.ts. */
  dna?: Dna
  /** Everyone else's is in lib/town.ts. */
  routine?: Routine
}

export const seedSpirits: SeedSpirit[] = [...townsfolk, ...newcomers, ...crowdByDay]
