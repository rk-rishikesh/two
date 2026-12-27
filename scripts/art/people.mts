/**
 * Photographs of everybody, each in the middle of something they really do. The places in town are
 * painted, the people are not. Everyone is photographed from a first picture in .art/photos/, so
 * they keep their face. Needs CHUTES_API_KEY.
 *
 *   pnpm art:people                    what is missing
 *   pnpm art:people walt mika/story    those again
 *   pnpm art:people --publish          takes nothing, only writes what is in .art/people/
 *
 * Run `pnpm art:standing` afterwards, for the people of After Dark.
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { photographAgain } from '../../lib/llm/chutes-media'
import { samePerson } from '../../lib/picture-prompt'
import { faceCrop, toSnapImages } from '../../lib/snap-format'
import { forgetResized } from './forget.mts'

try {
  process.loadEnvFile('.env')
} catch {
  // Real environment variables only.
}

const ROOT = path.resolve(import.meta.dirname, '../..')
/** The first is their portrait, the second what they last posted. */
const MOMENTS: Record<string, readonly [teaser: string, story?: string]> = {
  amara: ['sitting on the low wall of a small stone town square just after a night shift, morning light, smooth forehead, sleepy eyes and a slow amused half smile, a paper cup of tea in one hand', 'on the edge of an unmade sofa at home, tuning an old electric bass guitar that is not plugged in, looking down at it, concentrating, grey daylight'],
  ash: ['on the balcony of a white observatory dome in wind, hair blown sideways, squinting happily at the sky, a battered notebook held against the chest, bright cloudy daylight', 'at a cluttered desk under an observatory window, pen between the teeth, holding a notebook open and frowning at it, cloudy daylight'],
  bee: ['at the potting table of a small plant shop, soil on both hands and a smear of it on one cheek, laughing with eyes nearly shut, daylight through a dusty shop window', 'crouching between shelves of ferns in a plant shop, carefully lifting a small drooping plant, a worried tender look, daylight'],
  dev: ['on an old sofa by a window in the afternoon with a laptop on the knees, caught looking up from it, one eyebrow raised, dry half smile, a cold mug of coffee beside him', 'at a messy desk by a window, chin in one hand, staring at a laptop seen from behind, tired and unconvinced, crumbs and cables around, grey daylight'],
  jonah: ['behind the counter of a small corner shop, holding up one banana like a trophy, mid-joke with his mouth open and eyebrows up, daylight from the shop door', 'sitting on an upturned crate in the storeroom of a corner shop, eating noodles from a plain white bowl, caught mid-bite and embarrassed, plain daylight from a small window'],
  juno: ['leaning on the railing of an observatory balcony in the late afternoon, turning round to the camera in the middle of telling something, one hand open, laughing with bright eyes, hills behind', 'at a table covered in star charts by a big window, head propped on one hand, pencil behind one ear, smiling to herself at something on the paper, daylight'],
  kai: ['sitting on a bench in a small old wooden boat-shed gym after training, hair coming loose, sweat on the forehead, grinning, open doors and daylight behind', 'steadying a leather punching bag with both hands in an old wooden gym, listening to somebody, frowning kindly, daylight from the side'],
  leo: ['in a small bakery at sunrise, flour on his forearms, his jumper and one eyebrow, holding a tray of slightly uneven rolls, shy lopsided smile', 'asleep upright on a wooden chair beside a cooling rack of bread, mouth a little open, flour on his jumper, morning light'],
  mika: ['behind the bar of a small coffee shop in the morning, seen close from the shoulders up with arms and hands outside the picture, glancing at the camera with a crooked competitive grin, a few strands of hair falling loose, cups around, daylight from the shop window', 'tasting coffee from a small spoon at the bar of a coffee shop, nose wrinkled in disgust, several little cups lined up in front, daylight'],
  noor: ['outdoors in a small stone town square in bright early morning, just back from a run, hair coming loose, laughing at something just beside the camera', 'sitting on a kerb tying a muddy running shoe, looking up with a determined grin, wet street, pale morning light'],
  omar: ['at a corner table in a small cafe, leaning forward in the middle of a story, one hand in the air, eyes wide with laughter, a tiny coffee cup in front of him, daylight from the window', 'shuffling a worn deck of cards at a small table by a window, glancing up as if about to say something, amused, daylight'],
  selene: ['in an armchair by a tall window in an old library, reading glasses held in one hand, an open book on her lap, looking over at the camera, amused and unimpressed, soft daylight', 'at a wooden desk by a window, writing by hand in a thick notebook, lips pressed together, crumpled paper beside her, soft daylight'],
  tess: ['at a small wooden cafe table covered in handwritten pages, pen in hand, leaning in as if she has just asked a nosy question, bright curious smile, daylight', 'lying back in an old armchair with handwritten pages over her knees, one hand pushing up her glasses, wincing at something she has written, daylight'],
  walt: ['at his small kitchen table in the morning with a mug of tea, mid-chuckle, looking at the friend taking the picture, window light from the left, toast and a folded newspaper on the table', 'in the driver seat of a parked old red bus, wiping the steering wheel with a cloth, proud small smile, overcast daylight through the windscreen'],
  wren: ['in an attic by a round window, chin on one hand over a big open handwritten book, looking slightly past the camera as if remembering something, a faint smile, pale daylight', 'walking on a stony beach in thin morning fog, scarf blown sideways, looking down at a pebble in one open hand, absorbed'],
  zuri: ['sitting on the edge of a concrete skate bowl, a skateboard across her knees, laughing loudly with her head tipped back, bright daylight', 'crouching over an upside-down skateboard on the ground, tightening a wheel with a small tool, glancing up impatiently, overcast daylight'],
  rio: ['sitting on the steps of a small stone town square in the afternoon, big headphones around his neck and a crate of old records beside him, laughing at something he has just heard, daylight', 'at a small table by a window, holding an old record up to the daylight and squinting at it, pleased'],
  ivy: ['at a small wooden cafe table in daylight, a fine pen in one hand and an open sketchbook of leaves in front of her, looking up at the camera for a second too long, a tiny smile', 'at a desk by a window, drawing on a lemon with a fine pen, completely concentrated, daylight'],
  priya: ['crouching at the edge of a stony beach in daylight with a jam jar of sea water held up in one hand, in the middle of explaining something, bright amused eyes', 'at a cafe table covered in papers, chin on one hand, staring at a laptop seen from behind, defeated, a plate of toast beside her, daylight'],
  theo: ['in an old wooden gym in daylight, one hand resting on a wooden rail, just out of breath, open warm smile', 'sitting on a wooden floor with an ice pack on one knee, long trousers, wincing and laughing at the same time, daylight from tall windows'],
  kit: ['at a cafe table in daylight, leaning over a home-made game controller of wood and coloured buttons, cheeky triumphant grin', 'on the floor of a workshop beside an open old arcade machine, a screwdriver between the teeth, both hands in the wires, daylight'],
  margot: ['on a park bench in daylight with a pen behind one ear and a crumpled receipt in one hand, in the middle of telling a joke, one eyebrow up, a gap-toothed grin', 'at a cafe table, writing on a paper napkin, lips pressed together so as not to laugh at her own joke, daylight'],
  'night-luca': ['standing behind a small old wooden bar in the evening, drying a glass with a cloth, sleeves rolled to the elbow, listening with a small knowing smile, warm dim lamps'],
  'night-ines': ['standing in a small bar in the evening, one hand resting on a microphone stand, laughing between two songs, warm dim lamps'],
  'night-marlowe': ['standing on a rooftop terrace in the evening, hands in the coat pockets, hair a little windblown, one corner of the mouth raised, a string of plain warm bulbs behind'],
  'night-anouk': ['standing on a rooftop terrace in the evening, headphones around the neck, both hands round a mug of tea, a shy surprised smile, a string of plain warm bulbs behind'],
  'night-rafael': ['standing on a wooden pier in the evening, one hand held out as if inviting someone to dance, warm open smile, a string of plain warm bulbs behind'],
  'night-saoirse': ['standing beside an old wooden carousel in the evening, a spanner in one hand and grease on her fingers, cheeky grin, warm plain bulbs behind'],
  'night-cassius': ['standing at a card table in the evening, a deck of cards fanned in one hand, laughing at a trick that has just gone wrong, warm dim lamps'],
  'night-delphine': ['standing beside a roulette table in the evening, arms loosely folded, one eyebrow slightly raised, the smallest dry smile, warm dim lamps'],
  'night-rio': ['standing behind two record players in a small basement club, one headphone held against his ear, warm grin, dim coloured lamps'],
  'night-ivy': ['standing against a dark brick wall in a small basement club, a pen in one hand, small knowing smile, dim coloured lamps'],
  'night-priya': ['standing behind the counter of a small basement club, cutting a lemon, one eyebrow raised, amused, dim coloured lamps'],
  'night-theo': ['standing on the dance floor of a small basement club, one hand held out as if inviting someone to dance, open warm smile, dim coloured lamps'],
  'night-kit': ['leaning on an old arcade machine in a small basement club, a coin held up between two fingers, cheeky grin, dim coloured lamps'],
  'night-margot': ['standing beside a microphone stand in a small basement club, dry amused smile, one hand on her hip, dim coloured lamps'],
}

const args = process.argv.slice(2)
const named = args.filter((arg) => !arg.startsWith('--'))
const jobs = Object.entries(MOMENTS).flatMap(([slug, moments]) => moments.flatMap((moment, at) => (moment ? [{ id: `${slug}/${at ? 'story' : 'teaser'}`, slug, moment }] : [])))
const wanted = jobs.filter(({ id, slug }) => !named.length || named.includes(slug) || named.includes(id))
const taken = (id: string) => path.join(ROOT, '.art/people', `${id}.png`)

/** The crowd from the club has the same face on both sides of the bridge. */
const faceOf = (slug: string) => [slug, slug.replace('night-', '')].map((one) => path.join(ROOT, '.art/photos/spirits', one, 'teaser.webp')).find((file) => existsSync(file))

async function take({ id, slug, moment }: (typeof jobs)[number]) {
  const face = await sharp(faceOf(slug)).jpeg({ quality: 92 }).toBuffer()
  const prompt = samePerson(`Now they are ${moment}. ${id.endsWith('teaser') ? 'Seen from the waist up, the whole head in the frame, the face near the middle and in the upper third' : 'Seen from a few steps away'}`)
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const picture = await photographAgain(prompt, face, { apiKey: process.env.CHUTES_API_KEY!.trim(), signal: AbortSignal.timeout(60_000) })
      await mkdir(path.dirname(taken(id)), { recursive: true })
      await sharp(picture).png().toFile(taken(id))
      return console.log(`took ${id}`)
    } catch (error) {
      console.error(`missed ${id}: ${error instanceof Error ? error.message : error}`)
      await new Promise((resolve) => setTimeout(resolve, 4000 * attempt))
    }
  }
}

if (!args.includes('--publish')) {
  if (!process.env.CHUTES_API_KEY) throw new Error('Set CHUTES_API_KEY in .env first.')
  const queue = wanted.filter(({ id }) => named.length || !existsSync(taken(id)))
  // The machine takes two at a time.
  await Promise.all([0, 1].map(async () => {
    for (let job = queue.shift(); job; job = queue.shift()) await take(job)
  }))
}
for (const { id, slug } of wanted) {
  if (!existsSync(taken(id))) continue
  const picture = await readFile(taken(id))
  const folder = path.join(ROOT, 'public/media/spirits', slug)
  await mkdir(folder, { recursive: true })
  await writeFile(path.join(folder, `${id.split('/')[1]}.webp`), (await toSnapImages(picture)).full)
  if (id.endsWith('/teaser')) await writeFile(path.join(folder, 'avatar.webp'), await faceCrop(picture))
}
await forgetResized(ROOT)
