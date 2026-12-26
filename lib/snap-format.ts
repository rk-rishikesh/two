import sharp from 'sharp'

/** Head and shoulders pictures have the face in the upper middle. */
export async function faceCrop(input: Uint8Array): Promise<Buffer> {
  const { width, height } = await sharp(input, { limitInputPixels: 40_000_000 }).metadata()
  const tall = height > width * 1.3
  const size = Math.round(Math.min(width, height) * (tall ? 0.78 : 0.55))
  return sharp(input)
    .extract({ left: Math.round((width - size) / 2), top: Math.round(height * (tall ? 0.07 : 0.08)), width: size, height: size })
    .resize(320, 320)
    .webp({ quality: 84 })
    .toBuffer()
}

const WIDTH = 900
const HEIGHT = 1600

/** The standard way to say "made by a model" inside a file. https://cv.iptc.org/newscodes/digitalsourcetype/ */
const MADE_BY_AI = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`

/** Even grain hides that a square original was enlarged to fill a tall screen. */
let grain: Promise<Buffer> | undefined
const filmGrain = () =>
  (grain ??= sharp({ create: { width: WIDTH, height: HEIGHT, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 9 } } })
    .greyscale()
    .png()
    .toBuffer())

/**
 * Turns any picture into a snap: cropped to the middle, where every prompt puts the subject, tall, light enough for a phone, and labelled as AI-made. Also makes
 * the tiny blurred stand-in for locked snaps. At 36 pixels wide there is nothing in it to recover.
 */
export async function toSnapImages(input: Uint8Array): Promise<{ full: Buffer; locked: Buffer }> {
  const tall = await sharp(input, { limitInputPixels: 40_000_000 })
    .rotate()
    .resize(WIDTH, HEIGHT, { fit: 'cover', position: 'centre', kernel: 'lanczos3' })
    .sharpen({ sigma: 0.9 })
    .removeAlpha()
    .toBuffer()
  const [full, locked] = await Promise.all([
    sharp(tall).composite([{ input: await filmGrain(), blend: 'soft-light' }]).withXmp(MADE_BY_AI).webp({ quality: 82 }).toBuffer(),
    sharp(tall).resize(36, 64).blur(1.6).webp({ quality: 60 }).toBuffer(),
  ])
  return { full, locked }
}
