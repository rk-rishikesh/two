import type { Part } from '@/lib/town'

/**
 * What somebody is doing at home, for a photo of it. The chat only ever picks one of these: nothing
 * anybody wrote reaches the image model. Every one of them is dressed for it, whatever the chat says.
 */
export const POSES = {
  bed: { about: 'in bed, or on it', doing: 'sitting up in bed against the pillows, a thick duvet pulled up to the chest', room: 'an ordinary lived-in bedroom with rumpled plain bedding, a bedside table and a lamp', wear: 'a soft plain cotton T-shirt', captions: ['not getting up yet', 'my hair, i know', 'five more minutes', 'you again. good'] },
  sofa: { about: 'on the sofa', doing: 'curled up in the corner of a sofa under a wool blanket', room: 'a small, cosy living room with a lamp and a window', wear: null, captions: ['saved you the good corner', 'comfy. not moving', 'this is me, settled'] },
  floor: { about: 'sitting on the floor or the rug', doing: 'sitting on a rug with their back against the sofa', room: 'a small, cosy living room with a lamp and a window', wear: null, captions: ['the floor is better, honestly', 'down here'] },
  kitchen: { about: 'in the kitchen', doing: 'leaning back against a kitchen counter', room: 'a small, slightly messy kitchen with a kettle and mugs behind them', wear: null, captions: ['kettle is on', 'kitchen, as usual'] },
} as const satisfies Record<string, { about: string; doing: string; room: string; wear: string | null; captions: readonly string[] }>
export type Pose = keyof typeof POSES
export const POSE_IDS = Object.keys(POSES) as Pose[]

const LIGHT: Record<Part, string> = { morning: 'soft morning light through thin curtains', day: 'plain daylight from a window', evening: 'the last daylight and one warm lamp', night: 'dark outside, one warm lamp' }
const FACES = ['a sleepy half smile', 'a small, warm smile', 'one eyebrow up, trying not to smile', 'a calm, soft look'] as const
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]

/** The same person in other clothes. */
export const dressedIn = (look: string, wear: string) => (/\bwearing\b/.test(look) ? look.replace(/\bwearing [^,]*/, `wearing ${wear}`) : `${look}, wearing ${wear}`)

export function posed(pose: Pose, part: Part): { shot: string; caption: string } {
  const { doing, room, captions } = POSES[pose]
  return { shot: `{look}, ${pick(FACES)}, ${doing}, head and shoulders in frame, fully dressed, in ${room}, ${LIGHT[part]}`, caption: pick(captions) }
}

const OUR_BED = /\b(?:(?:we|we're|our|us)\b[^.!?]{0,30}\bbed|bed (?:next to|beside|with) (?:you|me|u))\b/i
/** Said in so many words, lately. For when the model that reads the chat is slow or unsure. */
export const saysInBed = (texts: readonly string[]) => texts.slice(-8).some((text) => OUR_BED.test(text.replace(/[’‘]/g, "'")))
