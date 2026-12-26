import 'server-only'
import { createHash, createHmac } from 'node:crypto'

/**
 * Hippius (Bittensor subnet 75) through its S3 door: https://docs.hippius.com
 * Three calls are all the app needs, so this signs them itself (AWS Signature Version 4) instead of
 * bringing in an SDK. Whatever is put here should already be encrypted: see lib/media.ts.
 */
export interface Bucket {
  name: string
  accessKey: string
  secretKey: string
}

const HOST = 's3.hippius.com'
const REGION = 'decentralized'
const WAIT_MS = 20_000

export class StorageError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
  }
}

const sha256 = (data: string | Uint8Array) => createHash('sha256').update(data).digest('hex')
const hmac = (key: string | Buffer, data: string) => createHmac('sha256', key).update(data).digest()

export function signed(method: string, path: string, body: Uint8Array, { accessKey, secretKey }: Bucket, now = new Date()): Record<string, string> {
  const time = now.toISOString().replace(/[-:]|\.\d{3}/g, '')
  const day = time.slice(0, 8)
  const hash = sha256(body)
  const names = 'host;x-amz-content-sha256;x-amz-date'
  const request = [method, path, '', `host:${HOST}`, `x-amz-content-sha256:${hash}`, `x-amz-date:${time}`, '', names, hash].join('\n')
  const scope = `${day}/${REGION}/s3/aws4_request`
  const key = ['s3', 'aws4_request'].reduce((made, part) => hmac(made, part), hmac(hmac(`AWS4${secretKey}`, day), REGION))
  const signature = hmac(key, ['AWS4-HMAC-SHA256', time, scope, sha256(request)].join('\n')).toString('hex')
  return {
    'x-amz-content-sha256': hash,
    'x-amz-date': time,
    Authorization: `AWS4-HMAC-SHA256 Credential=${accessKey}/${scope}, SignedHeaders=${names}, Signature=${signature}`,
  }
}

async function call(method: 'GET' | 'PUT' | 'DELETE', bucket: Bucket, name: string, body?: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer> | null> {
  const path = `/${bucket.name}/${name}`
  let response: Response
  let bytes: Uint8Array<ArrayBuffer>
  try {
    response = await fetch(`https://${HOST}${path}`, {
      method,
      headers: { ...signed(method, path, body ?? new Uint8Array(), bucket), ...(body && { 'Content-Type': 'application/octet-stream' }) },
      body,
      // A signature is for one address. A redirect here means something is wrong.
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(WAIT_MS),
    })
    bytes = new Uint8Array(await response.arrayBuffer())
  } catch (error) {
    throw new StorageError(`Hippius did not answer: ${error instanceof Error ? error.message : error}`)
  }
  if (response.ok) return bytes
  // S3 says what is wrong in <Code>. The rest of the answer can name the bucket or the key, so it stays out of the logs.
  const code = /<Code>(\w+)<\/Code>/.exec(new TextDecoder().decode(bytes.subarray(0, 2000)))?.[1]
  // A missing bucket is a mistake in the settings, not a missing picture.
  if (response.status === 404 && method !== 'PUT' && code !== 'NoSuchBucket') return null
  throw new StorageError(`Hippius answered ${response.status}${code ? ` ${code}` : ''}`, response.status)
}

/** Null when there is nothing by that name. */
export const getObject = (bucket: Bucket, name: string) => call('GET', bucket, name)
export const putObject = async (bucket: Bucket, name: string, bytes: Uint8Array<ArrayBuffer>) => void (await call('PUT', bucket, name, bytes))
/** Fine when it was already gone. */
export const deleteObject = async (bucket: Bucket, name: string) => void (await call('DELETE', bucket, name))
