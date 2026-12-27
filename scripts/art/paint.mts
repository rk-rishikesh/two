/**
 * Paints every place in the hand of the map: the rooms in its matte colours by day, the bus ride and
 * After Dark in the same colours by night. People are photographs, see people.mts.
 *
 *   pnpm art:paint              what is missing
 *   pnpm art:paint cafe bar     those again
 *   pnpm art:paint --publish    draws nothing, only writes what is in .art/painted/
 *
 * Rooms and the bus ride are painted over a first picture, kept in .art/photos/: to start from a new
 * one, delete it there. After Dark is painted from its description. Needs CHUTES_API_KEY.
 */
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { generateImage } from '../../lib/llm/chutes-media'
import { MATTE, MATTE_NIGHT } from '../../lib/picture-prompt'
import { forgetResized } from './forget.mts'

try {
  process.loadEnvFile('.env')
} catch {
  // Real environment variables only.
}

const ROOT = path.resolve(import.meta.dirname, '../..')
const MEDIA = path.join(ROOT, 'public/media')
const EDITOR = 'https://vonkaiser-qwen-image-edit-2511.chutes.ai/generate'
const WIDE = [2048, 1152] as const
const EMPTY = 'Seen from standing height, wide view with depth. Completely empty of people and animals. No text, no letters, no signs with writing.'

const ROOMS: Record<string, string> = {
  'places/shop': 'Inside a small crowded corner shop in an old stone house, shelves full of tins, jars and bottles up to the ceiling, a worn wooden counter with an old brass till and a jar of sweets, a hanging lamp, a window with rain and blue dusk',
  'places/plants': 'Inside a small plant shop in an old stone house, crammed with ferns, hanging pots and climbing vines, terracotta pots on wooden shelves, a potting table, warm lanterns between the leaves, tall windows with blue dusk',
  'places/clock': 'A small round cobbled town square at dusk after rain, an old stone clock tower with a slate spire and glowing yellow clock faces in the middle, stone houses with slate and terracotta roofs and lit windows all around, a wooden bench, street lamps',
  'places/depot': 'A small old brick bus depot at dusk with its big wooden doors open, a red double-decker bus standing inside under warm lamps, a workbench with tools, wet cobblestones outside',
  'places/kitchen': 'Inside a small tidy old-fashioned kitchen in a stone terraced house, an iron stove with a whistling kettle, a scrubbed wooden table with mugs and a teapot, checked curtains, plates on a dresser, a warm hanging lamp, a window with blue dusk',
  'places/park': 'A small riverside park at dusk, big old trees, wooden benches along a gravel path, glowing iron lamps, a slow river with a stone bridge, reeds, fallen leaves',
  'places/cafe': 'Inside a small cosy coffee shop in an old stone house by the sea, mismatched wooden chairs and round tables, a counter with a brass espresso machine and cakes under glass, hanging bulbs, a big rainy window with blue dusk and the harbour outside',
  'places/gym': 'Inside a gritty little gym in an old wooden boat shed, iron weights and barbells on a rack, a leather punching bag on a chain, a long mirror, ropes and oars on the plank walls, a bare hanging lamp, open doors to the harbour at dusk',
  'places/bowl': 'A concrete skate bowl with colourful abstract painted murals at the edge of a park at dusk, smooth curved walls, strings of warm bulbs overhead, trees and stone houses with lit windows behind',
  'places/dome': 'Inside an old observatory dome with a huge brass telescope pointing through the open slit at a starry blue sky, a desk with a lamp, wooden stairs, brass instruments',
  'places/library': 'Inside an old observatory library, tall curved shelves of books with a ladder, a brass orrery and a globe, a reading table with green lamps, a round window with the first stars',
  'places/cards': 'Inside a small round lamplit room full of cushions and patterned rugs, a low wooden table with a deck of cards face down and a candle, coloured glass lanterns, heavy curtains, a little window with blue dusk',
  'places/attic': 'An attic under sloping wooden beams, stacks of paper, ledgers and old boxes, brass lanterns, a writing desk with a candle, a round window over the roofs of a seaside town at dusk',
  'places/home': 'A small cosy living room in an old stone cottage, a worn sofa with a knitted blanket, a glowing fireplace, a floor lamp, books, a window with rain and blue dusk',
  'places/road': 'An empty winding seaside road at night, wet and shining, iron street lamps, low stone walls, hills with a white observatory dome in the distance, the dark sea on one side',
  'places/coast': 'A quiet stony coast at dusk with a low sea wall, calm dark blue water, a small fishing boat, a lighthouse glowing far away, the lit windows of a small stone town on the hill',
}
const NIGHTS: Record<string, string> = {
  'after-dark/bar': 'Inside a small old seaside bar at night: faded plum benches along the wall, round wooden tables with a small candle on each, a wooden bar with shelves of bottles, one big faded rose painted on the plaster wall, a record player, a window with slate blue night outside',
  'after-dark/club': 'Inside a small basement club at night: a small empty round wooden dance floor in the middle, a low brick ceiling with a string of coloured paper lanterns, a wooden table with two record players against faded plum walls with a big painted blue wave, three old wooden arcade machines along the right wall, a small wooden bar on the left, worn stone stairs going up at the back',
  'after-dark/casino': 'Inside a small old village casino at night: a big green felt roulette table with a wooden wheel in the middle, faded brick-red curtains, dusty plum walls with a painted moth, brass wall lamps, wooden chairs, a plank floor with a worn rug',
  'after-dark/pier': 'The end of an old wooden pier at night: a round wooden dance floor, simple railings with a string of small coloured paper lanterns, an old carousel with painted horses on the left, calm slate blue sea, a large cream moon in a dusty mauve sky',
  'after-dark/rooftop': 'A terracotta rooftop terrace at night above a small seaside village: two wooden deck chairs, one folded sage blanket, a small round table, plant pots, a string of small cream lanterns, roofs below, calm slate blue sea, a very large cream moon in a dusty mauve sky',
  'after-dark/street': 'A narrow cobbled village street at night leading down to the sea: old plaster houses in faded rose, plum and sage with slate roofs, wooden shutters, small cream lit windows, paper lanterns on a line across the street, flower pots, a large cream moon in a dusty mauve sky',
}
const RIDE = ['lights', 'seats', 'stop', 'stuck', 'town', 'walk', 'walt'].flatMap((name) => [`story/${name}-wide`, `story/${name}-tall`])

const args = process.argv.slice(2)
const named = args.filter((arg) => !arg.startsWith('--'))
const isNamed = (id: string) => named.some((name) => id === name || id.split('/').some((part) => part === name || part.replace(/-(?:wide|tall)$/, '') === name))
const wanted = [...Object.keys(ROOMS), ...Object.keys(NIGHTS), ...RIDE].filter((id) => !named.length || isNamed(id))
const paintedFile = (id: string) => path.join(ROOT, '.art/painted', `${id}.png`)
const photoFile = (id: string) => path.join(ROOT, '.art/photos', `${id}.webp`)
const publicFile = (id: string) => path.join(MEDIA, `${id}.webp`)

/** Told about the ground, the painter puts gravel in the bus. */
const INSIDE = 'Inside the bus everything is clean: a plain smooth floor, plain seats, no leaves, no stones, no rain indoors.'
const DRIVER = 'The driver is a Black man with dark brown skin on his face, neck and hands, and neat, even, short grey hair painted in one flat colour.'

const draft = async (words: string) => generateImage(`${words}. ${EMPTY}`, { apiKey: process.env.CHUTES_API_KEY!.trim(), signal: AbortSignal.timeout(50_000), size: WIDE, only: 'Z-Image-Turbo' })

async function repaint(id: string): Promise<Buffer> {
  if (id in NIGHTS) return draft(`${NIGHTS[id]}. ${MATTE_NIGHT}`)
  if (!existsSync(photoFile(id))) {
    await mkdir(path.dirname(photoFile(id)), { recursive: true })
    if (id in ROOMS) await sharp(await draft(ROOMS[id])).webp({ quality: 95 }).toFile(photoFile(id))
    else await copyFile(publicFile(id), photoFile(id))
  }
  const [width, height] = id.endsWith('-wide') || id in ROOMS ? [1536, 864] : [864, 1536]
  const photo = await sharp(photoFile(id)).resize(width, height, { fit: 'inside' }).jpeg({ quality: 92 }).toBuffer()
  const same = 'Keep exactly the same things, place and framing. Add nobody and nothing that is not in the photograph. The painting fills the whole picture to every edge, without any border, white paper or rough edge. No text.'
  const prompt = id in ROOMS
    ? `Repaint this photograph for a cosy village adventure game. ${MATTE} It is a bright morning: pale daylight fills the whole place and a pale blue and cream sky shows outside, no night, no dark corners, lamps off. ${same}`
    : `Repaint this photograph. ${/seats|walt/.test(id) ? `${MATTE_NIGHT.replace(' Dry ground.', '')} ${INSIDE} ${id.includes('walt') ? DRIVER : 'The bus is empty.'}` : MATTE_NIGHT} It is a rainy evening with a dusty mauve and slate blue sky. ${same}`
  const response = await fetch(EDITOR, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.CHUTES_API_KEY!.trim()}` },
    body: JSON.stringify({ prompt, image_b64s: [photo.toString('base64')], width, height, num_inference_steps: 8 }),
    signal: AbortSignal.timeout(60_000),
  })
  if (!response.ok) throw new Error(`answered ${response.status}`)
  return Buffer.from(await response.arrayBuffer())
}

async function draw(id: string) {
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const picture = await repaint(id)
      await mkdir(path.dirname(paintedFile(id)), { recursive: true })
      await sharp(picture).png().toFile(paintedFile(id))
      return console.log(`painted ${id}`)
    } catch (error) {
      console.error(`missed ${id}: ${error instanceof Error ? error.message : error}`)
      await new Promise((resolve) => setTimeout(resolve, 4000 * attempt))
    }
  }
}

if (!args.includes('--publish')) {
  if (!process.env.CHUTES_API_KEY) throw new Error('Set CHUTES_API_KEY in .env first.')
  const jobs = wanted.filter((id) => named.length || !existsSync(paintedFile(id)))
  // The machine that paints takes two at a time.
  await Promise.all([0, 1].map(async () => {
    for (let id = jobs.shift(); id; id = jobs.shift()) await draw(id)
  }))
}
for (const id of wanted) {
  if (!existsSync(paintedFile(id))) continue
  const picture = await readFile(paintedFile(id))
  const [width, height] = id in ROOMS || id in NIGHTS ? [1920, 1080] : id.endsWith('-wide') ? [1792, 1024] : [860, 1505]
  await writeFile(publicFile(id), await sharp(picture).resize(width, height, { fit: 'cover', kernel: 'lanczos3' }).webp({ quality: 82 }).toBuffer())
}
await forgetResized(ROOT)
