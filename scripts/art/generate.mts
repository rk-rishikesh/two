/**
 * Replaces the placeholder pictures with real ones, drawn on Chutes or by you.
 *
 *   pnpm art                    draws what is missing, then writes every file the app uses
 *   pnpm art walt teaser      only those
 *   pnpm art --redo juno story  draws them again
 *   pnpm art --once             one take of each instead of a few to choose from
 *   pnpm art --publish          draws nothing, only writes what is in .art/
 *
 * To use your own, save them as .art/mine/<slug>/<shot>.png (or jpg, webp) and run the last one.
 * They always win, and nothing here ever writes to that folder. `pnpm art --slots` makes the folders
 * and lists what is in them. Any size works; tall is best.
 *
 * Needs CHUTES_API_KEY. A picture costs well under a cent. Every take is kept in .art/ (not committed), so changing `pick` in shots.mts costs nothing.
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { generateImage, TALL, type Size } from '../../lib/llm/chutes-media'
import { phonePhoto, promptFor } from '../../lib/picture-prompt'
import { faceCrop, toSnapImages } from '../../lib/snap-format'
import { seedSpirits } from '../../prisma/spirits'
import { forgetResized } from './forget.mts'
import { SHOT_NAMES, shots, type ShotName } from './shots.mts'

try {
  process.loadEnvFile('.env')
} catch {
  // Real environment variables only.
}

const ROOT = path.resolve(import.meta.dirname, '../..')
const PUBLIC_SHOTS = new Set<ShotName>(['teaser', 'story'])

const args = process.argv.slice(2)
const redo = args.includes('--redo')
const once = args.includes('--once')
const slugs = seedSpirits.map(({ slug }) => slug)
const wantedSlugs = slugs.filter((slug) => !args.some((arg) => slugs.includes(arg)) || args.includes(slug))
const wantedShots = SHOT_NAMES.filter((name) => !args.some((arg) => SHOT_NAMES.includes(arg as ShotName)) || args.includes(name))

const takeFile = (slug: string, shot: ShotName, take: number) => path.join(ROOT, '.art', slug, `${shot}-${take}.png`)

/** Pictures made somewhere else, by hand or with another tool. */
const MINE = path.join(ROOT, '.art/mine')
const mineFile = (slug: string, shot: ShotName) => ['png', 'jpg', 'jpeg', 'webp'].map((type) => path.join(MINE, slug, `${shot}.${type}`)).find((file) => existsSync(file))

async function listSlots() {
  for (const slug of wantedSlugs) {
    await mkdir(path.join(MINE, slug), { recursive: true })
    const slots = wantedShots.filter((shot) => shots[slug][shot]).map((shot) => `${mineFile(slug, shot) ? '✓' : '·'} ${shot}`)
    console.log(`.art/mine/${slug}/  ${slots.join('  ')}`)
  }
}

/** One machine takes four at a time. */
const WORKERS = 4
const TIMEOUT_MS = 60_000
const TRIES = 2

async function drawOne(slug: string, shot: ShotName, take: number, prompt: string, size?: Size) {
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    const startedAt = Date.now()
    try {
      await writeFile(takeFile(slug, shot, take), await generateImage(prompt, { apiKey: process.env.CHUTES_API_KEY!, signal: AbortSignal.timeout(TIMEOUT_MS), size }))
      console.log(`drew ${slug}/${shot}-${take} in ${((Date.now() - startedAt) / 1000).toFixed(1)}s`)
      return
    } catch (error) {
      console.error(`missed ${slug}/${shot}-${take}: ${error instanceof Error ? error.message : error}`)
    }
  }
}

async function draw() {
  const jobs: (() => Promise<void>)[] = []
  for (const slug of wantedSlugs) {
    await mkdir(path.join(ROOT, '.art', slug), { recursive: true })
    const { look } = seedSpirits.find((spirit) => spirit.slug === slug)!
    for (const shot of wantedShots) {
      const plan = shots[slug][shot]
      if (!plan) continue
      const takes = once ? 1 : (plan.takes ?? 1)
      for (let take = 1; take <= takes; take++) {
        if (mineFile(slug, shot) || (existsSync(takeFile(slug, shot, take)) && !redo)) continue
        jobs.push(() => drawOne(slug, shot, take, plan.camera ? phonePhoto(plan.scene, look, plan.camera) : promptFor(plan.scene, look, plan.tall), plan.tall || plan.camera ? TALL : undefined))
      }
    }
  }
  await Promise.all(Array.from({ length: WORKERS }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) await job()
  }))
}

async function publish() {
  for (const slug of wantedSlugs) {
    const open = path.join(ROOT, 'public/media/spirits', slug)
    const hidden = path.join(ROOT, 'media/private/spirits', slug)
    await Promise.all([mkdir(open, { recursive: true }), mkdir(hidden, { recursive: true })])
    for (const shot of wantedShots) {
      if (!shots[slug][shot]) continue
      const source = mineFile(slug, shot) ?? takeFile(slug, shot, shots[slug][shot].pick ?? 1)
      if (!existsSync(source)) continue
      const { full } = await toSnapImages(await readFile(source))
      await writeFile(path.join(PUBLIC_SHOTS.has(shot) ? open : hidden, `${shot}.webp`), full)
      if (shot === 'teaser') {
        await writeFile(path.join(open, 'avatar.webp'), await faceCrop(await readFile(source)))
      }
    }
  }
}

if (args.includes('--slots')) {
  await listSlots()
} else {
  if (!args.includes('--publish')) {
    if (!process.env.CHUTES_API_KEY) throw new Error('Set CHUTES_API_KEY in .env first.')
    await draw()
  }
  await publish()
  await forgetResized(ROOT)
}
