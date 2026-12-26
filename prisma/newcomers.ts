import { intentsOf, JOBS, type Dna } from '../lib/dna'
import { personaOf } from '../lib/people/persona'
import { PLACES, type Routine } from '../lib/town'
import list from './newcomers.json'
import type { SeedSpirit } from './spirits'

/**
 * Eight more people for the town, most of them in their twenties. They were made from a DNA by the
 * same writer that makes people in the app, then edited by hand. Unlike those, they belong to everyone.
 */
type Newcomer = Omit<(typeof list)[number], 'dna' | 'routine'> & { dna: Dna; routine: Routine }

export const newcomers: SeedSpirit[] = (list as unknown as Newcomer[]).map(({ dna, tone, lore, hello, ...rest }) => ({
  ...rest,
  dna,
  name: dna.name,
  gender: dna.gender,
  district: PLACES[JOBS.find(({ id }) => id === dna.job)!.place].district,
  vibes: dna.vibes,
  intents: intentsOf(dna),
  format: 'MESSENGER',
  greeting: hello,
  voicePitch: 1,
  voiceRate: 1,
  mapX: 50,
  mapY: 50,
  systemPrompt: personaOf({ dna, age: rest.age, origin: 'TOWN' }, { tone, lore }),
}))
