/** `{look}` is replaced by the character's description, `{look, no spectacles}` by the same without them. */

/**
 * Says the age twice, because these models draw people younger than they are told to. Only words
 * for grown-ups: naming what they should not look like is a good way to get it.
 */
const agedAs = (look: string) => {
  const [, part, decade] = / in (?:her|his|their) (early|mid|late) (\w+)/.exec(look) ?? []
  if (decade === 'twenties') return `grown adult of about ${part === 'late' ? 29 : 26} with a fully adult face, defined jaw and cheekbones, faint smile lines and an adult build`
  return 'adult clearly over thirty with a mature adult face'
}

const COAT = '(?:jacket|coat|windbreaker|blazer)'
/** The same person with their coat off, in what they wear under it. A plain jumper if nobody ever said. */
export const withoutCoat = (look: string) => {
  const inside = look.replace(new RegExp(`wearing an? [^,]*?\\b${COAT}\\b[^,]*? over `), 'wearing ').replace(new RegExp(` under an? [^,]*?\\b${COAT}\\b`), '')
  return inside !== look ? inside : look.replace(new RegExp(`wearing an? [^,]*?\\b${COAT}\\b(?: (?:with|zipped)[^,]*?)?(?= and |,|$)`), 'wearing a plain dark crew-neck jumper')
}

/** Clothing rules are only for scenes with a character: in an empty room they summon a stranger. */
const whoFor = (scene: string, look: string) => {
  if (scene.includes('{look')) return `An invented ${agedAs(look)}, fully dressed in exactly the clothes described, every piece worn properly and nothing see-through.`
  if (scene.includes('hands') || scene.includes('a hand')) return 'Only the hands and sleeves are in frame, no face.'
  if (/seen from behind|the back of/.test(scene)) return 'Photographed from directly behind, facing away from the camera, face not visible.'
  return 'A still life of an unoccupied place, nobody there.'
}

export const promptFor = (scene: string, look: string, tall = false) =>
  `${tall ? 'Realistic full-body photograph, vertical 9:16, the whole body from head to feet in frame with space above and below' : 'Realistic candid photograph, square, subject centred'}: ${scene.replace('{look, no spectacles}', look.replace(' and round gold spectacles', '')).replace('{look}', look)}. ${whoFor(scene, look)} Natural texture and small imperfections, ${tall ? 35 : 50}mm lens, shallow depth of field, moody low light exactly as described, fine film grain. Not an illustration, not a 3D render.`

/**
 * Who held the phone, and how. People post selfies, not portraits: a picture taken from nowhere is
 * the first thing that looks made up.
 */
export const CAMERAS = {
  arm: 'Front-camera selfie at arm’s length, the phone held slightly above eye level, the outstretched arm and shoulder cut off by the edge of the frame, face close, off centre and slightly stretched by the wide lens, looking into the lens, the place visible behind',
  profile: 'Front-camera selfie for a profile picture, one outstretched arm holding the phone far out and cut off by the edge of the frame, waist up, the head small and centred in the top third of the frame, looking into the lens, plenty of the place visible around them',
  low: 'Front-camera selfie with the phone held low in one hand, looking down into the lens, face filling the upper half of the frame, ceiling or sky behind, caught between expressions',
  mirror: 'Mirror selfie: standing in front of a smudged full-length mirror, holding a dark phone at chest height in one hand and looking at its screen, the other arm hanging loosely, the whole body from head to shoes in the reflection',
  propped: 'Taken by a phone propped against something on a self-timer, camera low and a little crooked, waist up, busy and half looking at the lens, something blurry in the near foreground',
  friend: 'Snapshot by a friend on a phone, a few steps away, caught mid-movement and not quite posing, slightly crooked framing',
  pov: 'Taken from the seat, looking steeply down at the table, slightly crooked, the table edge in frame',
  view: 'Quick phone snapshot from standing height, horizon not quite level',
} as const
export type Camera = keyof typeof CAMERAS

/** What the free hand is up to in a profile picture. Left to itself the model folds everybody's arms. */
export const GESTURES = ['free hand pushing back their hair', 'free hand holding up a chipped mug', 'leaning sideways on one elbow', 'free hand making a loose peace sign', 'head tilted, free hand in a pocket', 'shrugging with the free hand open', 'free hand rubbing the back of the neck'] as const

/** The colours of the map by day. Nothing in town shines. */
export const MATTE = 'Hand-painted matte gouache illustration, soft flat brush strokes, muted pastel colours: sage green, terracotta, cream, slate blue and mustard. Soft even daylight. No gloss, no shine, no glow, no neon, no dramatic light.'
/** The same hand by night: the bus ride and After Dark. */
export const MATTE_NIGHT = 'Hand-painted matte gouache illustration for a cosy village adventure game, soft flat brush strokes, chalky muted colours of the night: dusty plum, faded rose, slate blue, sage green, warm ochre and cream. Gentle even moonlight, everything easy to see, lamps are small flat cream shapes. Dry ground. No gloss, no shine, no reflections, no glow, no neon, no black shadows, no dramatic light.'

/** The most the first picture model reads. Longer than this it answers with an error. */
const LONGEST = 1200
const STYLE = 'Ordinary phone camera: wide lens, everything roughly in focus, uneven light, slight noise and a little motion blur, true skin texture with pores and shine, a real expression and not a blank stare, nothing arranged. Not a studio portrait, not professional photography, not an illustration, no text.'
const SHORT_STYLE = 'Ordinary phone camera, uneven light, slight noise, true skin texture, a real expression. Not a studio portrait, not an illustration, no text.'

export function phonePhoto(scene: string, look: string, camera: Camera): string {
  const photo = photoOf(scene, look, camera)
  // Only the style gives way. The age and the clothes are said in full every time.
  return `${photo} ${photo.length + STYLE.length < LONGEST ? STYLE : SHORT_STYLE}`
}

const photoOf = (scene: string, look: string, camera: Camera) =>
  `Real unedited phone photo, vertical 9:16. ${CAMERAS[camera]}. It shows: ${scene.replace('{look, no spectacles}', look).replace('{look}', look)}. ${whoFor(scene, look)}`

const UNPOSED = 'Unposed phone photo from a friend’s camera roll. True skin with natural texture, clear and unmarked arms and hands, a few stray hairs, no retouching, no make-up look. Ordinary clean whole clothes with a few soft creases. Soft natural light from the place itself, true muted colours, slightly imperfect framing. Nothing glossy, not a studio portrait, no text, no logos.'
/** For the model that is handed a photo of them, and only needs telling what is different this time. */
export const samePerson = (scene: string, wearing = 'the same clothes') =>
  `A new photograph of exactly the same person as in the picture: same face, same adult age, same hair, fully dressed in ${wearing}. ${scene}. ${UNPOSED}`

/** The same as `phonePhoto`, for somebody whose photo comes along. */
export const phonePhotoOf = (scene: string, look: string, camera: Camera) =>
  samePerson(`${CAMERAS[camera]}. It shows: ${scene.replace(/\{look(?:, no spectacles)?\}/, 'this person')}. Nobody else is in it`, /\bwearing (.+)$/.exec(look)?.[1])
