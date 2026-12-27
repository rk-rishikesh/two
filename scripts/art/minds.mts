/**
 * The people who stand for the models in "The Clockwork", and the green they stand on, in the matte
 * daylight colours of the map. Needs CHUTES_API_KEY and, for cutting them out, a Mac.
 *
 *   pnpm art:minds              draws the missing takes and publishes the one named in TAKEN
 *   pnpm art:minds painter 2    publishes another take
 *
 * Takes are kept in .art/minds/ (not committed). To draw one again, delete it there.
 */
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { generateImage, TALL } from '../../lib/llm/chutes-media'
import { MATTE } from '../../lib/picture-prompt'
import { forgetResized } from './forget.mts'

try {
  process.loadEnvFile('.env')
} catch {
  // Real environment variables only.
}

const MINDS: Record<string, string> = {
  talker: 'a warm sturdy woman of fifty with a silver-streaked dark bun and brown skin, a long sage green coat over a cream jumper, a terracotta scarf, wide slate trousers, brown boots, one hand raised mid-story and the other holding a thick notebook',
  runner: 'a lean man of thirty-five with short curly black hair, a short beard and dark brown skin, a slate blue postman jacket with cream piping, rolled mustard trousers, worn walking shoes, a big canvas satchel full of letters over one shoulder, one foot forward and hands on the strap',
  inspector: 'a tall woman of forty-five with a straight grey bob and light skin, a long terracotta trench coat with a belt, slate trousers, sturdy laced boots, holding up a large brass magnifying glass in one hand, the other hand on her hip',
  painter: 'a broad man of fifty-five with a round belly, a big white moustache and tanned skin, a cream painter smock with colourful paint stains, sage green trousers, brown clogs, a wooden palette in one hand and a long brush in the other',
  sketcher: 'a tall slim man of sixty-five with long grey hair tied back, a grey beard and light skin, a mustard beret, a long slate blue artist coat over a cream striped jumper, brown trousers, brown boots, a big flat portfolio under one arm and a pencil in the other hand',
  singer: 'an elegant man of sixty with short white hair and dark skin, a dusty rose waistcoat over a cream shirt with rolled sleeves, slate trousers, polished brown shoes, holding a small brass hand horn, the other hand on his chest',
  keeper: 'a stocky woman of sixty with short white hair and light brown skin, a mustard yellow oilskin coat, a slate knitted jumper, dark green rubber boots, a brass spyglass in one hand, the other hand in her pocket',
  snapper: 'a sturdy woman of forty-five with short wavy auburn hair and light brown skin, a plum corduroy jacket over a cream shirt, a mustard scarf, slate trousers, brown boots, an old folding camera held in both hands at chest height',
  traveller: 'a man of forty with a shaved head, a trimmed beard and olive skin, a sand coloured travelling coat, a sage knitted scarf, brown trousers, walking boots, an old leather suitcase in one hand',
}
/** The middle of each face, from the left of the finished picture, which is 1400 high. */
const FACES: Record<string, number> = { talker: 363, runner: 405, inspector: 290, painter: 480, sketcher: 275, singer: 306, keeper: 343, traveller: 400, snapper: 340 }
const FACE = 330
const GREEN = 'A quiet village green on a small island in soft morning daylight: a wide empty lawn of short grass with a few daisies and a round flat stone in the middle foreground, low grey stone cottages with terracotta and slate roofs and round leafy trees only along the far edge, a stone clock tower far away, a very large pale cream and powder blue sky filling the top two thirds. Nobody there. No text.'

const ROOT = path.resolve(import.meta.dirname, '../..')
const TAKES = 2
/** Where the second take came out better. */
const TAKEN: Record<string, number> = { painter: 2, green: 2, singer: 2, sketcher: 2 }
const [only, pick] = process.argv.slice(2)
const takeFile = (name: string, take: number, kind = '') => path.join(ROOT, '.art/minds', `${name}-${take}${kind}.png`)
const OUT = path.join(ROOT, 'public/media/minds')
const names = [...Object.keys(MINDS), 'green'].filter((name) => !only || name === only)
await mkdir(path.dirname(takeFile('x', 1)), { recursive: true })
await mkdir(OUT, { recursive: true })

const jobs = names.flatMap((name) => Array.from({ length: TAKES }, (_, index) => async () => {
  const file = takeFile(name, index + 1)
  if (existsSync(file)) return
  const isPerson = name in MINDS
  const prompt = isPerson
    ? `Full-body character design for a cosy village adventure game, vertical, standing and facing the viewer, the whole body from hair to shoes in frame with space all around: ${MINDS[name]}. An invented grown adult with a mature adult face, realistic adult proportions, confident and friendly. ${MATTE} Alone on a plain flat pale cream background, no shadow, no scenery, no text.`
    : `${GREEN} ${MATTE}`
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      return await sharp(await generateImage(prompt, { apiKey: process.env.CHUTES_API_KEY!.trim(), signal: AbortSignal.timeout(50_000), size: isPerson ? TALL : [2048, 1152] })).png().toFile(file)
    } catch (error) {
      console.error(`missed ${name} ${index + 1}: ${error instanceof Error ? error.message : error}`)
    }
  }
}))
// One machine takes two at a time.
await Promise.all([0, 1].map(async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) await job()
}))

for (const name of names) {
  const source = takeFile(name, Number(pick ?? TAKEN[name] ?? 1))
  if (!existsSync(source)) continue
  if (!(name in MINDS)) {
    await sharp(source).resize(2048, 1152).webp({ quality: 82 }).toFile(path.join(OUT, `${name}.webp`))
    continue
  }
  const cut = takeFile(name, Number(pick ?? TAKEN[name] ?? 1), '-cut')
  execFileSync('swift', [path.join(import.meta.dirname, 'cut.swift'), source, cut], { stdio: 'inherit' })
  const body = await sharp(cut).trim({ threshold: 10 }).png().toBuffer()
  // Feet on the bottom edge and everybody as tall as each other.
  const standing = await sharp(body).resize({ height: 1400 }).png().toBuffer()
  await sharp(standing).webp({ quality: 86 }).toFile(path.join(OUT, `${name}.webp`))
  const room = await sharp(standing).extend({ top: 24, left: FACE, right: FACE, background: '#e4dcc6' }).png().toBuffer()
  await sharp(room).extract({ left: FACES[name] + FACE / 2, top: 0, width: FACE, height: FACE }).flatten({ background: '#e4dcc6' }).resize(192, 192).webp({ quality: 84 }).toFile(path.join(OUT, `${name}-face.webp`))
}
await forgetResized(ROOT)
