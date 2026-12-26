import 'server-only'
import sharp from 'sharp'
import { GESTURES } from '@/lib/picture-prompt'
import { drawRaw, type Sitter } from '@/lib/snap-image'
import { faceCrop, toSnapImages } from '@/lib/snap-format'

type Portrait = { avatar: Buffer; portrait: Buffer }

/** The first picture of someone: a selfie at work. Throws when nobody delivers. */
export async function drawPortrait(sitter: Sitter, shot: string): Promise<Portrait> {
  const mood = MOODS[Math.floor(Math.random() * MOODS.length)]
  const gesture = GESTURES[Math.floor(Math.random() * GESTURES.length)]
  const drawn = await drawRaw(`{look}, ${mood}, ${gesture}, ${shot}`, sitter, 'profile', 3)
  const [{ full }, avatar] = await Promise.all([toSnapImages(drawn), faceCrop(drawn)])
  return { avatar, portrait: full }
}
/** Asked for mildly, they all come out blank. */
const MOODS = ['laughing with teeth showing and eyes creased', 'grinning widely at the lens', 'smirking with one eyebrow raised', 'biting back a laugh, cheeks lifted', 'smiling warmly with crinkled eyes', 'pulling a mock-serious face, about to crack up']

/** For when there is no image model: their colours and their initial. */
export async function paintPlaceholder(from: string, to: string, name: string): Promise<Portrait> {
  const draw = (width: number, height: number) =>
    sharp(
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="100%" height="100%" fill="#14161f"/><circle cx="${width / 2}" cy="${height * 0.42}" r="${width * 0.34}" fill="url(#g)"/><text x="50%" y="${height * 0.42}" dy="0.35em" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="${width * 0.34}" fill="#0a0a0c">${name[0]}</text></svg>`,
      ),
    )
      .webp({ quality: 84 })
      .toBuffer()
  const [avatar, portrait] = await Promise.all([draw(320, 320), draw(900, 1600)])
  return { avatar, portrait }
}
