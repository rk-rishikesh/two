/**
 * Draws the backdrop of every place in town, for the scenes that happen there.
 *
 *   pnpm art:places             draws what is missing
 *   pnpm art:places depot park  draws those again
 *
 * Your own win: put a tall picture at public/media/places/<id>.webp and it is never drawn over
 * unless you name it here. Costs what one picture costs, see SNAP_IMAGE_MAX_USD.
 */
import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { FREE_IMAGE_MODELS, generateImage, TALL } from '../../lib/llm/images'
import { SPOT_IDS, spotOf } from '../../lib/scene'
import { forgetResized } from './forget.mts'

try {
  process.loadEnvFile('.env')
} catch {
  // Real environment variables only.
}

const ROOT = path.resolve(import.meta.dirname, '../..')
const FOLDER = path.join(ROOT, 'public/media/places')
const gateway = {
  url: process.env.ANTSEED_GATEWAY ?? 'http://localhost:8379/v1',
  apiKey: process.env.ANTSEED_API_KEY,
  models: process.env.SNAP_IMAGE_MODELS ? process.env.SNAP_IMAGE_MODELS.split(',') : FREE_IMAGE_MODELS.slice(0, 1),
  maxUsd: Number(process.env.SNAP_IMAGE_MAX_USD || 0),
}
const named = process.argv.slice(2)
const jobs = SPOT_IDS.filter((id) => id !== 'yours').filter((id) => (named.length ? named.includes(id) : !existsSync(path.join(FOLDER, `${id}.webp`))))
await mkdir(FOLDER, { recursive: true })
await Promise.all(
  Array.from({ length: gateway.maxUsd > 0 ? 5 : 1 }, async () => {
    for (let id = jobs.shift(); id; id = jobs.shift()) {
      const prompt = `Realistic photograph of ${spotOf(id).look}, in the evening, warm practical lights. Completely empty, no people, no animals, no text or signs. Eye level, wide angle, vertical, lived-in and ordinary, natural colours, slightly grainy phone photo.`
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          const drawn = await generateImage(gateway, prompt, AbortSignal.timeout(gateway.maxUsd > 0 ? 45_000 : 120_000), TALL)
          await writeFile(path.join(FOLDER, `${id}.webp`), await sharp(drawn).resize(900, 1600, { fit: 'cover' }).webp({ quality: 74 }).toBuffer())
          console.log(`drew ${id}`)
          break
        } catch (error) {
          console.error(`missed ${id}: ${error instanceof Error ? error.message : error}`)
        }
      }
    }
  }),
)
await forgetResized(ROOT)
