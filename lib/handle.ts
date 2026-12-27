import 'server-only'
import { createHmac } from 'node:crypto'
import { env } from '@/lib/env'

const FIRST = ['sleepy', 'salty', 'quiet', 'lucky', 'crooked', 'brave', 'rusty', 'velvet', 'loud', 'gentle', 'midnight', 'paper', 'copper', 'stormy', 'sunny', 'stubborn', 'borrowed', 'golden', 'foggy', 'restless', 'spare', 'northern', 'polite', 'electric']
const SECOND = ['gull', 'lantern', 'teacup', 'anchor', 'umbrella', 'moth', 'pigeon', 'biscuit', 'compass', 'kettle', 'otter', 'ladder', 'pebble', 'ticket', 'whistle', 'mitten', 'comet', 'turnip', 'harbour', 'button', 'sparrow', 'marble', 'cardigan', 'postcard']

/** What somebody is called on Murmur. Made up, always the same for them, and says nothing about who they are. */
export function handleOf(userId: string): string {
  const bytes = createHmac('sha256', env.sessionSecret).update(`handle:${userId}`).digest()
  return `${FIRST[bytes[0] % FIRST.length]}_${SECOND[bytes[1] % SECOND.length]}_${10 + (bytes.readUInt16BE(2) % 90)}`
}
