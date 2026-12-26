/**
 * Records every character's voice line. Who sounds like what is in lib/voices.ts.
 *
 *   pnpm voices               records the lines that are new or have changed
 *   pnpm voices walt --redo   records Walt again
 *   pnpm voices --redo        everyone again
 *
 * Run `pnpm db:seed` afterwards. All of them together cost a cent or two.
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { speak } from '../../lib/llm/chutes-media'
import { toMp3 } from '../../lib/llm/speech'
import { VOICE_MODEL, VOICES } from '../../lib/voices'
import { seedSpirits } from '../../prisma/spirits'

try {
  process.loadEnvFile('.env')
} catch {
  // Real environment variables only.
}

if (!process.env.CHUTES_API_KEY) throw new Error('Set CHUTES_API_KEY in .env first.')

const ROOT = path.resolve(import.meta.dirname, '../..')
const LIST = path.join(ROOT, 'prisma/voices.json')
type Voice = { line: string; url: string; ms: number; model: string; voice: string }
const voices: Record<string, Voice> = existsSync(LIST) ? JSON.parse(await readFile(LIST, 'utf8')) : {}

const args = process.argv.slice(2)
const redo = args.includes('--redo')
const named = args.filter((arg) => !arg.startsWith('--'))

async function record(slug: string, line: string) {
  const voice = VOICES[slug]
  const { audio, ms } = await toMp3(await speak(line, { apiKey: process.env.CHUTES_API_KEY!, voice, signal: AbortSignal.timeout(30_000), withinMs: 30_000 }))
  const folder = path.join(ROOT, 'public/media/spirits', slug)
  await mkdir(folder, { recursive: true })
  await writeFile(path.join(folder, 'voice.mp3'), audio)
  voices[slug] = { line, url: `/media/spirits/${slug}/voice.mp3`, ms, model: VOICE_MODEL, voice }
  console.log(`${slug}: ${voice}, ${(ms / 1000).toFixed(1)}s, ${Math.round(audio.length / 1024)} KB`)
}

const jobs = seedSpirits.filter(({ slug, voiceLine }) => (!named.length || named.includes(slug)) && (redo || voices[slug]?.line !== voiceLine || voices[slug].voice !== VOICES[slug]))
/** More than two at a time and Chutes answers that it is too busy. */
const TRIES = 5
await Promise.all(
  Array.from({ length: 2 }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const { slug, voiceLine } = job
      for (let nth = 1; ; nth++) {
        try {
          await record(slug, voiceLine)
          break
        } catch (error) {
          if (nth === TRIES) {
            console.error(`missed ${slug}: ${error instanceof Error ? error.message : error}`)
            process.exitCode = 1
            break
          }
          await new Promise((resolve) => setTimeout(resolve, nth * 2_000))
        }
      }
    }
  }),
)
await writeFile(LIST, `${JSON.stringify(Object.fromEntries(seedSpirits.flatMap(({ slug }) => (voices[slug] ? [[slug, voices[slug]]] : []))), null, 2)}\n`)
