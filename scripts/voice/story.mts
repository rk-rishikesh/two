/**
 * Records Walt telling the story in lib/story.ts, on Chutes.
 *
 *   pnpm voices:story
 */
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { speak } from '../../lib/llm/chutes-media'
import { toMp3 } from '../../lib/llm/speech'
import { CHAPTERS, STORY, storyAudio } from '../../lib/story'
import { VOICES } from '../../lib/voices'

try {
  process.loadEnvFile('.env')
} catch {
  // Real environment variables only.
}
const apiKey = process.env.CHUTES_API_KEY
if (!apiKey) throw new Error('Set CHUTES_API_KEY in .env first.')

const PUBLIC = path.resolve(import.meta.dirname, '../../public')
// One after the other: more than two at a time and Chutes answers that it is too busy.
for (const chapter of CHAPTERS) {
  const { audio, ms } = await toMp3(await speak(STORY[chapter].join(' '), { apiKey, voice: VOICES.walt, signal: AbortSignal.timeout(40_000), withinMs: 40_000 }))
  const file = path.join(PUBLIC, storyAudio(chapter))
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, audio)
  console.log(`${chapter}: ${(ms / 1000).toFixed(1)}s, ${Math.round(audio.length / 1024)} KB`)
}
