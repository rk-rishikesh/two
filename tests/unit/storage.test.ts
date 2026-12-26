import { mkdtemp, readdir, rm, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { env } from '@/lib/env'
import { signed } from '@/lib/hippius'
import { catchUp, mediaStore, seal, sealedName, unseal } from '@/lib/media'

const SECRET = 'a-media-key-only-for-these-tests-0123456789'
const PICTURE = new Uint8Array(Buffer.from('RIFF a picture of somebody'))
let home: string
/** What Hippius holds, by path. */
const held = new Map<string, Uint8Array>()
let down = false
/** Runs while a request is under way. */
let meanwhile: ((method: string) => Promise<void>) | undefined
let calls: string[] = []
let picture = 0
/** A new one each time: pictures looked at lately are kept in memory. */
const fresh = () => `generated/person-iris-${++picture}-avatar.webp`
const forgetRecent = () => (globalThis as unknown as { media: { recent: Map<string, unknown> } }).media.recent.clear()
/** Pictures are sent in the background. */
const sent = () => Promise.allSettled((globalThis as unknown as { media: { sending: Map<string, Promise<void>> } }).media.sending.values())
const waiting = () => readdir(path.join(home, 'media/waiting')).catch(() => [])

beforeEach(async () => {
  home = await mkdtemp(path.join(tmpdir(), 'spirits-media-'))
  vi.spyOn(process, 'cwd').mockReturnValue(home)
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  held.clear()
  down = false
  meanwhile = undefined
  calls = []
  vi.stubEnv('HIPPIUS_BUCKET', 'town-pictures')
  vi.stubEnv('HIPPIUS_ACCESS_KEY', 'hip_test')
  vi.stubEnv('HIPPIUS_SECRET_KEY', 'test-secret')
  vi.stubEnv('MEDIA_KEY', SECRET)
  vi.stubGlobal('fetch', async (url: string, { method, body, headers }: { method: string; body?: Uint8Array; headers: Record<string, string> }) => {
    calls.push(`${method} ${url}`)
    if (down) throw new TypeError('fetch failed')
    expect(headers.Authorization).toContain('Credential=hip_test/')
    const action = meanwhile
    meanwhile = undefined
    await action?.(method)
    const at = new URL(url).pathname
    if (method === 'PUT') held.set(at, body!)
    if (method === 'DELETE') return new Response(null, { status: held.delete(at) ? 204 : 404 })
    if (method === 'GET') return held.has(at) ? new Response(new Uint8Array(held.get(at)!)) : new Response('<Error><Code>NoSuchKey</Code></Error>', { status: 404 })
    return new Response(null)
  })
})
afterEach(async () => {
  await sent()
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  await rm(home, { recursive: true, force: true })
})

test('requests are signed with AWS Signature Version 4', () => {
  const bucket = { name: 'town-pictures', accessKey: 'hip_test', secretKey: 'test-secret' }
  // Worked out separately in Python. Hippius took this signer's requests too, on December 26, 2026.
  expect(signed('PUT', '/town-pictures/abc', new TextEncoder().encode('hello'), bucket, new Date('2026-12-26T10:11:12.345Z'))).toMatchObject({
    'x-amz-date': '20261226T101112Z',
    Authorization: 'AWS4-HMAC-SHA256 Credential=hip_test/20261226/decentralized/s3/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=75809ce9f5a9b87dd32793b04d9460e8452c6712942faf8cb3e71899e148f05f',
  })
})

test('a picture goes to Hippius encrypted, under a name that says nothing, and comes back', async () => {
  const key = fresh()
  await mediaStore.write(key, PICTURE)
  await sent()
  const [[at, sealed]] = [...held]
  expect(at).toMatch(/^\/town-pictures\/[0-9a-f]{64}$/)
  expect(Buffer.from(sealed).includes('somebody')).toBe(false)
  expect(await waiting()).toEqual([])
  forgetRecent()
  expect(await mediaStore.read(key)).toEqual(PICTURE)
  // The second look does not ask again.
  const asked = calls.length
  expect(await mediaStore.read(key)).toEqual(PICTURE)
  expect(calls).toHaveLength(asked)
  await mediaStore.remove(key)
  expect(held.size).toBe(0)
  expect(await mediaStore.read(key)).toBeNull()
  expect(await waiting()).toEqual([])
})

test('nobody waits for a picture to reach Hippius', async () => {
  const key = fresh()
  let arrive = () => {}
  meanwhile = () => new Promise((done) => (arrive = done))
  await mediaStore.write(key, PICTURE)
  expect(held.size).toBe(0)
  expect(await mediaStore.read(key)).toEqual(PICTURE)
  await vi.waitFor(() => expect(calls).toHaveLength(1))
  arrive()
  await sent()
  expect(held.size).toBe(1)
})

test('a changed or swapped picture is refused', () => {
  const sealed = seal(SECRET, 'generated/a.webp', PICTURE)
  expect(unseal(SECRET, 'generated/a.webp', sealed)).toEqual(PICTURE)
  expect(() => unseal(SECRET, 'generated/b.webp', sealed)).toThrow()
  expect(() => unseal(`${SECRET}x`, 'generated/a.webp', sealed)).toThrow()
  sealed[20] ^= 1
  expect(() => unseal(SECRET, 'generated/a.webp', sealed)).toThrow()
  expect(() => unseal(SECRET, 'generated/a.webp', new Uint8Array(5))).toThrow('Not a sealed picture')
})

test('a picture made while Hippius is down is kept, shown, and sent later', async () => {
  down = true
  const key = fresh()
  await mediaStore.write(key, PICTURE)
  await sent()
  forgetRecent()
  expect(await mediaStore.read(key)).toEqual(PICTURE)
  expect(await waiting()).toEqual([sealedName(SECRET, key)])
  await catchUp()
  expect(await waiting()).toHaveLength(1)
  down = false
  await catchUp()
  expect(await waiting()).toEqual([])
  expect(held.size).toBe(1)
})

test('a picture deleted while Hippius is down is gone at once, and there as soon as it is back', async () => {
  const key = fresh()
  await mediaStore.write(key, PICTURE)
  await sent()
  down = true
  await mediaStore.remove(key)
  expect(await mediaStore.read(key)).toBeNull()
  down = false
  expect(await mediaStore.read(key)).toBeNull()
  await catchUp()
  expect(held.size).toBe(0)
  expect(await waiting()).toEqual([])
})

test('a picture deleted while it is being sent does not stay behind', async () => {
  const key = fresh()
  meanwhile = async (method) => {
    expect(method).toBe('PUT')
    await mediaStore.remove(key)
  }
  await mediaStore.write(key, PICTURE)
  await sent()
  expect(held.size).toBe(0)
  expect(await waiting()).toEqual([])
  expect(await mediaStore.read(key)).toBeNull()
})

test('a picture deleted while it is being read is not remembered', async () => {
  const key = fresh()
  await mediaStore.write(key, PICTURE)
  await sent()
  forgetRecent()
  const at = [...held.keys()][0]
  const sealed = held.get(at)!
  meanwhile = async () => {
    await mediaStore.remove(key)
    held.set(at, sealed)
  }
  await mediaStore.read(key)
  held.clear()
  expect(await mediaStore.read(key)).toBeNull()
})

test('one being sent already is not sent twice, or taken for removed', async () => {
  const key = fresh()
  meanwhile = () => catchUpSoon()
  let second: Promise<void> | undefined
  const catchUpSoon = async () => {
    second = catchUp()
    await new Promise((done) => setTimeout(done, 30))
  }
  await mediaStore.write(key, PICTURE)
  await sent()
  await second
  expect(calls.filter((call) => call.startsWith('PUT'))).toHaveLength(1)
  expect(held.size).toBe(1)
})

test('pictures from before Hippius are still found, and seeded ones never leave', async () => {
  const key = fresh()
  await mkdir(path.join(home, 'media/generated'), { recursive: true })
  await mkdir(path.join(home, 'media/private/spirits/walt'), { recursive: true })
  await writeFile(path.join(home, 'media', key), PICTURE)
  await writeFile(path.join(home, 'media/private/spirits/walt/pool-1.webp'), PICTURE)
  expect(await mediaStore.read(key)).toEqual(PICTURE)
  const asked = calls.length
  expect(await mediaStore.read('private/spirits/walt/pool-1.webp')).toEqual(PICTURE)
  expect(calls).toHaveLength(asked)
  expect(() => mediaStore.read('generated/../secret.webp')).toThrow('Bad media key')
})

test('a missing bucket is an error, not a missing picture', async () => {
  vi.stubGlobal('fetch', async () => new Response('<Error><Code>NoSuchBucket</Code><BucketName>town-pictures</BucketName></Error>', { status: 404 }))
  await expect(mediaStore.read(fresh())).rejects.toThrow(/^Hippius answered 404 NoSuchBucket$/)
})

test('wrong settings say what is wrong, and pictures stay on this disk', async () => {
  expect(env.hippiusProblem).toBeUndefined()
  vi.stubEnv('MEDIA_KEY', '')
  expect(env.hippiusProblem).toBe('MEDIA_KEY is not set.')
  vi.stubEnv('MEDIA_KEY', 'short')
  expect(env.hippiusProblem).toContain('at least 32')
  vi.stubEnv('MEDIA_KEY', SECRET)
  vi.stubEnv('HIPPIUS_BUCKET', 'My Town')
  expect(env.hippiusProblem).toContain('not a bucket name')
  const key = fresh()
  await mediaStore.write(key, PICTURE)
  await sent()
  expect(calls).toEqual([])
  expect(await mediaStore.read(key)).toEqual(PICTURE)
  for (const name of ['HIPPIUS_BUCKET', 'HIPPIUS_ACCESS_KEY', 'HIPPIUS_SECRET_KEY']) vi.stubEnv(name, '')
  expect(env.hippius).toBeUndefined()
  expect(env.hippiusProblem).toBeUndefined()
})
