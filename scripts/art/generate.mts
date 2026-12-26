/**
 * Replaces the placeholder pictures with real ones, drawn by an Antseed image model or by you.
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
 * Only sellers charging $0 are used unless SNAP_IMAGE_MAX_USD says otherwise. Every take is kept in
 * .art/ (not committed), so changing `pick` in shots.mts costs nothing.
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { FREE_IMAGE_MODELS, generateImage, TALL, type ImageGateway } from '../../lib/llm/images'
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

const gateway: ImageGateway = {
  url: process.env.ANTSEED_GATEWAY ?? 'http://localhost:8379/v1',
  apiKey: process.env.ANTSEED_API_KEY,
  models: process.env.SNAP_IMAGE_MODELS ? process.env.SNAP_IMAGE_MODELS.split(',') : FREE_IMAGE_MODELS.slice(0, 1),
  maxUsd: Number(process.env.SNAP_IMAGE_MAX_USD || 0),
}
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

/** Free sellers draw one at a time. Paid ones take a few. */
const WORKERS = gateway.maxUsd > 0 ? 6 : 1
/** A paid picture takes under ten seconds, so a slow one has hung and is asked for again. */
const TIMEOUT_MS = gateway.maxUsd > 0 ? 45_000 : 120_000
const TRIES = 2

async function drawOne(slug: string, shot: ShotName, take: number, prompt: string, size?: string) {
  for (let attempt = 1; attempt <= TRIES; attempt++) {
    const startedAt = Date.now()
    try {
      await writeFile(takeFile(slug, shot, take), await generateImage(gateway, prompt, AbortSignal.timeout(TIMEOUT_MS), size))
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
  if (!args.includes('--publish')) await draw()
  await publish()
  await forgetResized(ROOT)
}
