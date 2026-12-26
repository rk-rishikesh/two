/**
 * Stores a small made-up file at Hippius, reads it back, deletes it, and says how long each took.
 *
 *   pnpm check:storage
 *
 * Exits with 1 when something is wrong. Nothing of anybody's is sent, and nothing is left behind.
 */
import { randomBytes } from 'node:crypto'
import { env } from '../lib/env'
import { deleteObject, getObject, putObject } from '../lib/hippius'
import { seal, sealedName, unseal } from '../lib/media'

try {
  process.loadEnvFile('.env')
} catch {
  // Real environment variables only.
}
const { hippius } = env
if (!hippius) {
  console.error(env.hippiusProblem ?? 'Set HIPPIUS_BUCKET, HIPPIUS_ACCESS_KEY and HIPPIUS_SECRET_KEY in .env first. Nothing was checked.')
  process.exit(1)
}
const { bucket, mediaKey } = hippius

async function timed<T>(doing: string, run: () => Promise<T>): Promise<T> {
  const start = Date.now()
  const result = await run()
  console.log(`${doing.padEnd(10)} ${String(Date.now() - start).padStart(6)} ms`)
  return result
}
function must(right: boolean, wrong: string) {
  if (!right) throw new Error(wrong)
}

const key = `generated/check-${randomBytes(6).toString('hex')}.webp`
const name = sealedName(mediaKey, key)
/** About as big as a picture. */
const bytes = new Uint8Array(randomBytes(150_000))
let stored = false
try {
  stored = true
  await timed('store', () => putObject(bucket, name, seal(mediaKey, key, bytes)))
  for (let round = 0; round < 3; round++) {
    const back = await timed('read', () => getObject(bucket, name))
    must(back !== null, 'It was stored, but it is not there.')
    must(Buffer.from(unseal(mediaKey, key, back!)).equals(Buffer.from(bytes)), 'What came back is not what was stored.')
  }
  const open = await fetch(`https://s3.hippius.com/${bucket.name}/${name}`, { redirect: 'manual' })
  must(!open.ok, 'Anyone can read this bucket. Make it private.')
  console.log(`no key     refused (${open.status})`)
  await timed('delete', () => deleteObject(bucket, name))
  stored = false
  must((await timed('look again', () => getObject(bucket, name))) === null, 'It was deleted, but it can still be read.')
  console.log('\nHippius works.')
} catch (error) {
  console.error(`\n${error instanceof Error ? error.message : error}`)
  if (stored) await deleteObject(bucket, name).catch(() => console.error(`Could not delete the test file ${name}.`))
  process.exitCode = 1
}
