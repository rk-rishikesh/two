import 'server-only'
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { env } from '@/lib/env'
import { deleteObject, getObject, putObject, type Bucket } from '@/lib/hippius'

/**
 * Where pictures sent in chats live. Keys look like "private/spirits/walt/pool-1.webp" (seeded) or
 * "generated/<uuid>.webp". Nothing here has a public URL: the routes under /api are the only way out.
 *
 * Seeded pictures stay on this disk. Drawn ones go to Hippius (Bittensor subnet 75) when it is set up, encrypted
 * here first and under names that say nothing, so whoever holds them has neither the picture nor whose it is.
 */
export interface MediaStore {
  read(key: string): Promise<Uint8Array<ArrayBuffer> | null>
  write(key: string, bytes: Uint8Array): Promise<void>
  remove(key: string): Promise<void>
}

const KEY = /^(?:private|generated)\/[a-z0-9][a-z0-9/-]*\.webp$/

const SEEDED = /^private\/spirits\/([a-z0-9-]+)\/pool-(\d)\.webp$/
/** The pictures people send are not in the repository. Until `pnpm placeholders` or `pnpm art` made some, they send one everyone can see. */
async function standIn(key: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const [, slug, number] = SEEDED.exec(key) ?? []
  if (!slug) return null
  const file = path.join(/*turbopackIgnore: true*/ process.cwd(), 'public/media/spirits', slug, Number(number) % 2 ? 'story.webp' : 'teaser.webp')
  return readFile(file).then((bytes) => new Uint8Array(bytes), () => null)
}

const onDisk = (...parts: string[]) => path.join(/*turbopackIgnore: true*/ process.cwd(), 'media', ...parts)
const ifThere = (error: NodeJS.ErrnoException) => {
  if (error.code !== 'ENOENT') throw error
  return null
}

const localStore: MediaStore = {
  async read(key) {
    const bytes = await readFile(onDisk(key)).catch(ifThere)
    return bytes ? new Uint8Array(bytes) : standIn(key)
  },
  async write(key, bytes) {
    await mkdir(path.dirname(onDisk(key)), { recursive: true })
    await writeFile(onDisk(key), bytes)
  },
  async remove(key) {
    await rm(onDisk(key), { force: true })
  },
}

/** AES-256-GCM: a version byte, 12 random bytes, the picture, 16 bytes that prove nobody changed it or swapped it for another. */
const VERSION = 1
const subkey = (secret: string, use: string) => Buffer.from(hkdfSync('sha256', secret, '', `spirits.world/media/${use}`, 32))

export function seal(secret: string, key: string, bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', subkey(secret, 'seal'), iv).setAAD(Buffer.from(key))
  return new Uint8Array(Buffer.concat([Buffer.of(VERSION), iv, cipher.update(bytes), cipher.final(), cipher.getAuthTag()]))
}

export function unseal(secret: string, key: string, sealed: Uint8Array): Uint8Array<ArrayBuffer> {
  if (sealed.length < 29 || sealed[0] !== VERSION) throw new Error('Not a sealed picture.')
  const decipher = createDecipheriv('aes-256-gcm', subkey(secret, 'seal'), sealed.subarray(1, 13), { authTagLength: 16 })
  decipher.setAAD(Buffer.from(key)).setAuthTag(sealed.subarray(-16))
  return new Uint8Array(Buffer.concat([decipher.update(sealed.subarray(13, -16)), decipher.final()]))
}

/** What a picture is called at Hippius. The key itself can hold a resident's name. */
export const sealedName = (secret: string, key: string) => createHmac('sha256', subkey(secret, 'name')).update(key).digest('hex')

/** Pictures looked at lately, so a chat with ten of them does not wait on the network ten times. */
const KEEP = 60
/** On globalThis, because Next can load this file more than once and they all have to agree. */
const shared = ((globalThis as unknown as { media?: { recent: Map<string, Uint8Array<ArrayBuffer>>; removals: number; sending: Map<string, Promise<void>> } }).media ??= {
  recent: new Map(),
  /** Counts removals, so a read that was under way does not put a removed picture back in `recent`. */
  removals: 0,
  sending: new Map(),
})
const { recent, sending } = shared
function remember(key: string, bytes: Uint8Array<ArrayBuffer>) {
  recent.delete(key)
  recent.set(key, bytes)
  if (recent.size > KEEP) recent.delete(recent.keys().next().value!)
  return bytes
}

/**
 * What Hippius did not take yet: "<name>" is a sealed picture to send, "<name>.gone" one to delete there.
 * Nobody loses a photo, or keeps one they deleted, because the network was down.
 */
const waiting = (file = '') => onDisk('waiting', file)
async function setAside(file: string, bytes: Uint8Array) {
  await mkdir(waiting(), { recursive: true })
  // Renamed into place, so nothing half written is ever sent.
  const draft = waiting(`${file}.${randomBytes(4).toString('hex')}.part`)
  await writeFile(draft, bytes)
  await rename(draft, waiting(file))
}
const grumble = (doing: string, error: unknown) => console.warn(`[media] could not ${doing}, will try again:`, error instanceof Error ? error.message : error)

const hippiusStore = (bucket: Bucket, secret: string): MediaStore => ({
  async read(key) {
    const kept = recent.get(key)
    if (kept) return remember(key, kept)
    const name = sealedName(secret, key)
    const before = shared.removals
    if (await readFile(waiting(`${name}.gone`)).catch(ifThere)) return null
    const sealed = (await readFile(waiting(name)).catch(ifThere)) ?? (await getObject(bucket, name))
    // Not there: drawn before Hippius was set up, or gone.
    if (!sealed) return localStore.read(key)
    const bytes = unseal(secret, key, sealed)
    return before === shared.removals ? remember(key, bytes) : bytes
  },
  async write(key, bytes) {
    const name = sealedName(secret, key)
    const sealed = seal(secret, key, bytes)
    // On disk first: a restart in the middle of sending loses nothing either.
    await setAside(name, sealed)
    // A delete still waiting was for an older picture of that name, which this one replaces.
    await rm(waiting(`${name}.gone`), { force: true })
    remember(key, new Uint8Array(bytes))
    // Not waited for: it can take seconds, and somebody is waiting for their photo.
    void send(bucket, name).catch((error) => grumble('store a picture', error))
  },
  async remove(key) {
    const name = sealedName(secret, key)
    shared.removals++
    recent.delete(key)
    await setAside(`${name}.gone`, new Uint8Array([1]))
    await Promise.all([rm(waiting(name), { force: true }), localStore.remove(key)])
    await erase(bucket, name).catch((error) => grumble('delete a picture', error))
  },
})

/** One at a time for each picture, so that a missing file can only mean it was removed. */
function send(bucket: Bucket, name: string): Promise<void> {
  const already = sending.get(name)
  if (already) return already
  const sent = sendNow(bucket, name).finally(() => sending.delete(name))
  sending.set(name, sent)
  return sent
}

async function sendNow(bucket: Bucket, name: string) {
  const sealed = await readFile(waiting(name)).catch(ifThere)
  if (!sealed) return
  await putObject(bucket, name, new Uint8Array(sealed))
  if ((await rm(waiting(name)).catch(ifThere)) !== null) return
  // Removed while it was on its way, and it may have landed after the delete did.
  await setAside(`${name}.gone`, new Uint8Array([1]))
  await erase(bucket, name)
}

async function erase(bucket: Bucket, name: string) {
  await deleteObject(bucket, name)
  await rm(waiting(`${name}.gone`), { force: true })
}

/** Sends and deletes what had to wait. Gives up for now after a few failures: Hippius is down, or the settings are wrong. */
export async function catchUp() {
  const { hippius } = env
  if (!hippius) return
  const files = (await readdir(waiting()).catch(ifThere)) ?? []
  const jobs = [
    ...files.filter((file) => /^[0-9a-f]{64}\.gone$/.test(file)).map((file) => () => erase(hippius.bucket, file.slice(0, 64))),
    ...files.filter((file) => /^[0-9a-f]{64}$/.test(file)).map((file) => () => send(hippius.bucket, file)),
  ]
  let failed = 0
  for (const job of jobs) {
    try {
      await job()
    } catch (error) {
      grumble('catch up', error)
      if (++failed === 3) return
    }
  }
}

const CATCH_UP_MS = 5 * 60_000
const running = globalThis as unknown as { mediaTimer?: NodeJS.Timeout }

/** Started once per server, from instrumentation.ts. */
export function startMedia() {
  clearInterval(running.mediaTimer)
  if (env.hippiusProblem) console.warn(`[media] Hippius is not used, pictures stay on this disk: ${env.hippiusProblem}`)
  if (!env.hippius) return
  let busy = false
  const look = async () => {
    if (busy) return
    busy = true
    await catchUp()
      .catch((error) => grumble('catch up', error))
      .finally(() => (busy = false))
  }
  void look()
  running.mediaTimer = setInterval(look, CATCH_UP_MS)
  running.mediaTimer.unref()
}

const store = (key: string): MediaStore => {
  const { hippius } = env
  return hippius && key.startsWith('generated/') ? hippiusStore(hippius.bucket, hippius.mediaKey) : localStore
}

const checked =
  <T extends unknown[], R>(call: (key: string, ...rest: T) => Promise<R>) =>
  (key: string, ...rest: T): Promise<R> => {
    if (!KEY.test(key)) throw new Error(`Bad media key: ${key}`)
    return call(key, ...rest)
  }

export const mediaStore: MediaStore = {
  read: checked((key) => store(key).read(key)),
  write: checked((key, bytes: Uint8Array) => store(key).write(key, bytes)),
  remove: checked((key) => store(key).remove(key)),
}
