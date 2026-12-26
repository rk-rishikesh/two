import 'server-only'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

/**
 * Where pictures sent in chats live. Keys look like "private/spirits/walt/pool-1.webp" (seeded) or
 * "generated/<uuid>.webp". Nothing here has a public URL: /api/snap/[id]/media is the only way out.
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

const localStore: MediaStore = {
  async read(key) {
    try {
      return new Uint8Array(await readFile(path.join(/*turbopackIgnore: true*/ process.cwd(), 'media', key)))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      return standIn(key)
    }
  },
  async write(key, bytes) {
    const file = path.join(/*turbopackIgnore: true*/ process.cwd(), 'media', key)
    await mkdir(path.dirname(file), { recursive: true })
    await writeFile(file, bytes)
  },
  async remove(key) {
    await rm(path.join(/*turbopackIgnore: true*/ process.cwd(), 'media', key), { force: true })
  },
}

const checked =
  <T extends unknown[], R>(call: (key: string, ...rest: T) => Promise<R>) =>
  (key: string, ...rest: T): Promise<R> => {
    if (!KEY.test(key)) throw new Error(`Bad media key: ${key}`)
    return call(key, ...rest)
  }

/** Swap this for an R2 or S3 client to run on more than one server. */
export const mediaStore: MediaStore = { read: checked(localStore.read), write: checked(localStore.write), remove: checked(localStore.remove) }
