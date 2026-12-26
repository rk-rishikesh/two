/**
 * Portraits of the people of After Dark, drawn on Chutes. `pnpm art:night` draws the missing ones, and
 * `pnpm art:night night-luca 2` publishes the second take. Takes are kept in .art/ (not committed).
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { generateImage, TALL } from '../../lib/llm/chutes-media'
import { faceCrop, toSnapImages } from '../../lib/snap-format'
import { nightfolk } from '../../prisma/nightfolk'
import { forgetResized } from './forget.mts'

try {
  process.loadEnvFile('.env')
} catch {
  // Real environment variables only.
}

const ROOT = path.resolve(import.meta.dirname, '../..')
const TAKES = 2
const [only, pick] = process.argv.slice(2)
const people = nightfolk.filter(({ slug }) => !only || slug === only)
const takeFile = (slug: string, take: number) => path.join(ROOT, '.art', slug, `teaser-${take}.png`)

const jobs = people.flatMap(({ slug, look, scene, age }) =>
  Array.from({ length: TAKES }, (_, index) => async () => {
    const file = takeFile(slug, index + 1)
    if (existsSync(file)) return
    await mkdir(path.dirname(file), { recursive: true })
    const prompt = `Realistic candid portrait photograph, vertical, head to waist, face in the upper third: ${look}, ${scene}. An invented adult of ${age} with a mature adult face, fully dressed in exactly the clothes described. Natural skin texture and small imperfections, 50mm lens, shallow depth of field, moody rose and violet neon mixed with warm lamplight, fine film grain. Not an illustration, not a 3D render. No text.`
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        return await writeFile(file, await generateImage(prompt, { apiKey: process.env.CHUTES_API_KEY!.trim(), signal: AbortSignal.timeout(50_000), size: TALL }))
      } catch (error) {
        console.error(`missed ${slug} ${index + 1}: ${error instanceof Error ? error.message : error}`)
      }
    }
  }),
)
// One machine takes two at a time.
await Promise.all([0, 1].map(async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) await job()
}))

for (const { slug } of people) {
  const source = takeFile(slug, Number(pick ?? 1))
  if (!existsSync(source)) continue
  const picture = await readFile(source)
  const folder = path.join(ROOT, 'public/media/spirits', slug)
  await mkdir(folder, { recursive: true })
  await writeFile(path.join(folder, 'teaser.webp'), (await toSnapImages(picture)).full)
  await writeFile(path.join(folder, 'avatar.webp'), await faceCrop(picture))
}
await forgetResized(ROOT)
