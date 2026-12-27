import 'server-only'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { env } from '@/lib/env'
import { posed, POSES } from '@/lib/chat/poses'
import type { Setting } from '@/lib/chat/setting'
import type { Spirit } from '@/lib/generated/prisma/client'
import { cameraFor, imagine } from '@/lib/imagine'
import { aiMode } from '@/lib/llm'
import { generateImage, photographAgain, PICTURE_CHUTES, TALL } from '@/lib/llm/chutes-media'
import { bookMedia } from '@/lib/llm/usage'
import { plansOn } from '@/lib/life/plans'
import { mediaStore } from '@/lib/media'
import { pictureKey } from '@/lib/people/keys'
import { isFit } from '@/lib/picture-check'
import { phonePhoto, phonePhotoOf, withoutCoat, type Camera } from '@/lib/picture-prompt'
import type { SnapVibe } from '@/lib/pricing'
import { toSnapImages } from '@/lib/snap-format'
import { sceneFor } from '@/lib/snap-scenes'
import { spotOf } from '@/lib/scene'
import { PLACES, whereIs, type PlaceId, type TownTime } from '@/lib/town'
import { inOutfit, SLEEPWEAR } from '@/lib/wardrobe'

/** Long enough for a second model to draw it when the first one hangs. */
const TAKE_MS = 40_000
const TAKES = 2

export const canDraw = () => env.newPictures

/** Who is in the picture. Without their own photo to go by, somebody who fits the description. */
export type Sitter = Pick<Spirit, 'look'> & Partial<Pick<Spirit, 'slug' | 'face' | 'teaserSnapUrl'>>

/** Their portrait, for a model that can keep a face. */
async function photoOf({ slug, face, teaserSnapUrl }: Sitter): Promise<Buffer | null> {
  if (!slug || !teaserSnapUrl) return null
  const seeded = /^\/media\/spirits\/([a-z0-9-]+)\/teaser\.webp$/.exec(teaserSnapUrl)?.[1]
  const bytes = seeded ? await readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), 'public/media/spirits', seeded, 'teaser.webp')) : face ? await mediaStore.read(pictureKey(slug, face, 'portrait')) : null
  return bytes && sharp(bytes).jpeg({ quality: 90 }).toBuffer()
}

/** Draws one scene, exactly as it comes, and looks at it before anybody else does. Throws when nobody delivers one that is fit to send. */
export async function drawRaw(scene: string, sitter: Sitter, camera: Camera, takes = TAKES, firstOnly = false) {
  const { chutesApiKey } = env
  const known = scene.includes('{look') && !firstOnly ? await photoOf(sitter).catch(() => null) : null
  for (let take = 1; ; take++) {
    try {
      // Once with their own face. When that cannot be had, a stranger who looks like them beats no picture.
      const again = known && take === 1 ? await photographAgain(phonePhotoOf(scene, sitter.look, camera), known, { apiKey: chutesApiKey!, signal: AbortSignal.timeout(TAKE_MS), book: bookMedia }).catch(() => null) : null
      const picture = again ?? (await generateImage(phonePhoto(scene, sitter.look, camera), { apiKey: chutesApiKey!, signal: AbortSignal.timeout(TAKE_MS), size: TALL, only: firstOnly ? PICTURE_CHUTES[0].name : undefined, book: bookMedia }))
      if (aiMode() === 'live' && !(await isFit(picture))) throw new Error('not fit to send')
      return picture
    } catch (error) {
      if (take >= takes) throw error
    }
  }
}

export async function drawPicture(scene: string, sitter: Sitter, camera: Camera, firstOnly = false) {
  const { full, locked } = await toSnapImages(await drawRaw(scene, sitter, camera, TAKES, firstOnly))
  return { full, blurred: `data:image/webp;base64,${locked.toString('base64')}` }
}

/**
 * Draws a requested snap: something made up for this moment, or failing that one of the scenes in
 * lib/snap-scenes.ts. Null when there is neither. With a `setting` it is there, whatever their day says.
 * `wish` is what they were asked to wear, from lib/wardrobe.ts.
 */
export async function drawSnap(spirit: Spirit, vibe: SnapVibe, time: TownTime, setting: Setting | null = null, wish: string | null = null) {
  const wear = wish
  const dressed = wear ? { ...spirit, look: inOutfit(spirit.look, wear) } : setting?.coatOff ? { ...spirit, look: withoutCoat(spirit.look) } : spirit
  if (setting?.pose && vibe !== 'food' && vibe !== 'view') {
    const { shot, caption } = posed(setting.pose, time.part)
    const sitter = wish || !POSES[setting.pose].wear ? (wear ? dressed : { ...spirit, look: withoutCoat(spirit.look) }) : { ...spirit, look: inOutfit(spirit.look, SLEEPWEAR) }
    return { ...(await drawPicture(shot, sitter, 'arm', true)), caption }
  }
  if (setting) {
    const look = setting.pose ? POSES[setting.pose].room : spotOf(setting.spot, spirit.name).look
    const doing = { place: setting.spot in PLACES ? (setting.spot as PlaceId) : 'clock', doing: `having a slow, easy time here with a friend, who is out of the picture${setting.spot === 'home' ? '. It is their own home' : ''}` } as const
    const plan = (await imagine(spirit, { time, doing, kind: vibe, look, beside: true }).catch(() => null)) ?? { ...at(vibe, look), camera: cameraFor(vibe) }
    // Nobody ever says what they wear below, and left open the model may leave it out.
    const frame = wear || !plan.shot.includes('{look}') ? '' : plan.camera === 'mirror' ? '. They wear long dark jeans' : '. Framed from the chest up, legs out of the frame, long dark jeans if any of them shows'
    // Said again last, because a place with a window soon turns into the street outside it.
    return { ...(await drawPicture(`${plan.shot}. The place is ${look}${frame}`, dressed, plan.camera)), caption: plan.caption }
  }
  const doing = whereIs(spirit, time, await plansOn(time.day))
  const imagined = doing && aiMode() === 'live' ? await imagine(spirit, { time, doing, kind: vibe }).catch(() => null) : null
  const fixed = imagined ? null : sceneFor(spirit, vibe)
  const plan = imagined ?? (fixed && { shot: wear ? fixed.scene.replace(', dark trousers and boots', '') : fixed.scene, caption: fixed.caption, camera: cameraFor(vibe) })
  return plan && { ...(await drawPicture(plan.shot, dressed, plan.camera)), caption: plan.caption }
}

/** For when nobody can make one up. */
const at = (vibe: SnapVibe, look: string) =>
  vibe === 'food' ? { shot: `two mugs of tea and a plate of toast on a low table, ${look}`, caption: 'yours is getting cold' }
  : vibe === 'view' ? { shot: `${look}, quiet and empty`, caption: 'the calm bit' }
  : { shot: `{look}, a small easy smile, ${look}`, caption: 'right this second' }
