/**
 * What each seed picture shows. An image model cannot be handed the same face twice, so only the
 * teaser looks straight at you. The rest are hands, backs, profiles and shadows, which
 * is what people send anyway.
 */
import { JOBS } from '../../lib/dna'
import { GESTURES, type Camera } from '../../lib/picture-prompt'
import type { SnapVibe } from '../../lib/pricing'
import { newcomers } from '../../prisma/newcomers'
import { POOL, sceneFor } from '../../lib/snap-scenes'

export const SHOT_NAMES = ['teaser', 'story', 'pool-1', 'pool-2', 'pool-3', 'pool-4'] as const
export type ShotName = (typeof SHOT_NAMES)[number]

/** For `{look}`, see lib/picture-prompt.ts. */
type Shot = {
  scene: string
  /** How many to draw, for the ones worth choosing between. */
  takes?: number
  /** Head to toe, drawn 9:16. */
  tall?: boolean
  /** Taken on a phone, the way everything newer is. Also 9:16. */
  camera?: Camera
  /** Which take is used. */
  pick?: number
}

/** A teaser and a story each. The pictures people ask for are in lib/snap-scenes.ts. */
export const shots: Record<string, Partial<Record<ShotName, Shot>>> = {
  jonah: {
    teaser: { takes: 3, scene: '{look}, head and shoulders, behind the till of a small corner shop at night, grinning into the camera, shelves of snacks out of focus' },
    story: { scene: 'an empty corner shop aisle at night with a yellow mop bucket on the floor, shelves of snacks on both sides, warm light' },
  },
  noor: {
    teaser: { takes: 3, scene: '{look}, head and shoulders, under a street clock at dawn, smiling into the camera, breath visible in the cold' },
    story: { scene: 'five runners seen from behind under one umbrella on a wet street at dawn' },
  },
  walt: {
    teaser: { takes: 3, scene: '{look}, head and shoulders, in a kitchen at 3am holding a mug of tea, kind half smile into the camera, warm lamp' },
    story: { scene: 'an old tabby cat asleep on the driver seat of a parked night bus, depot lights' },
  },
  bee: {
    teaser: { takes: 3, scene: '{look}, head and shoulders, among hanging plants in a small shop at night, delighted smile into the camera, warm lamps' },
    story: { scene: 'a potted fern on a cinema seat in the back room of a plant shop, projector light' },
  },
  selene: {
    teaser: { takes: 3, scene: '{look}, head and shoulders, in an old observatory library at night, calm half smile into the camera, brass instruments out of focus' },
    story: { scene: 'an empty armchair beside a brass telescope in a dark observatory, stars through the open dome' },
  },
  omar: {
    teaser: { takes: 3, scene: '{look}, head and shoulders, at a small lamplit table with a face-down deck of cards, amused, looking into the camera, cushions out of focus' },
    story: { scene: 'close view of two hands in white shirt cuffs shuffling an old deck of cards under a lamp' },
  },
  juno: {
    teaser: { takes: 3, scene: '{look}, head and shoulders, beside the eyepiece of a large telescope at night, excited smile into the camera, open dome behind' },
    story: { scene: 'the open dome of an observatory at night from inside, a large telescope in silhouette, the Milky Way above' },
  },
  wren: {
    teaser: { takes: 3, scene: '{look}, head and shoulders, in an attic full of paper and lanterns at night, faraway look just past the camera, violet light' },
    story: { scene: 'an open ledger full of handwriting on an attic floor at night, lantern light, a feather between the pages' },
  },
}

// The pictures people ask for.
for (const [slug, own] of Object.entries(shots)) {
  for (const [index, vibe] of POOL.entries()) {
    const { scene, tall } = sceneFor({ slug }, vibe)!
    own[`pool-${index + 1}` as ShotName] = { scene, tall }
  }
}

const CAMERA_FOR: Partial<Record<SnapVibe, Camera>> = { work: 'propped', food: 'pov', view: 'view', full: 'mirror' }
const SMILES = ['laughing with teeth showing and eyes creased', 'smirking with one eyebrow raised', 'grinning widely at the lens', 'smiling warmly with crinkled eyes', 'biting back a laugh, cheeks lifted']
/** Everyone who came later is photographed the way people photograph themselves. */
const byPhone = (person: { slug: string; dna?: unknown }, shot: string, index: number) => {
  shots[person.slug] = {
    teaser: { camera: 'profile', scene: `{look}, ${SMILES[index % SMILES.length]}, ${GESTURES[index % GESTURES.length]}, ${shot}` },
    story: { camera: 'low', scene: `{look}, caught between two expressions, mid-sentence, ${shot}` },
  }
  for (const [at, vibe] of POOL.entries()) {
    const { scene } = sceneFor(person, vibe)!
    shots[person.slug][`pool-${at + 1}` as ShotName] = { camera: CAMERA_FOR[vibe], scene: vibe === 'full' ? `{look}, a relaxed half smile, dark trousers and trainers, in the hallway of a small flat` : scene }
  }
}
for (const [index, person] of newcomers.entries()) byPhone(person, JOBS.find(({ id }) => id === person.dna!.job)!.shot, index)
// These three used to look ten years older than they are.
byPhone({ slug: 'jonah' }, 'behind the counter of a small corner shop at night, full shelves behind', 2)
byPhone({ slug: 'bee' }, 'in a plant shop crowded with ferns, warm lamps', 0)
byPhone({ slug: 'juno' }, 'beside a large telescope inside an observatory dome at night, warm lamp light', 3)
// Propped up on a shelf, the camera kept finding a customer behind them.
shots.bee['pool-1'] = { camera: 'arm', scene: '{look}, grinning with soil on one cheek, a repotted fern on the workbench beside them' }
