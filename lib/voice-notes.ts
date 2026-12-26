import 'server-only'
import { db } from '@/lib/db'
import { env } from '@/lib/env'
import type { User } from '@/lib/generated/prisma/client'
import { ApiError } from '@/lib/http'
import { speak } from '@/lib/llm/chutes-media'
import { toMp3, type Recording } from '@/lib/llm/speech'
import { bookMedia } from '@/lib/llm/usage'
import { VOICES } from '@/lib/voices'

/** Past this, reading it now beats hearing it later. */
const RECORD_MS = 18_000
/** Most take a second or two and some never come, so a second one is asked for by then. */
const SECOND_TAKE_MS = 6_000

/** A voice that is too busy still is if it is asked again at once. */
const BREATH_MS = 1_500

const sleep = (ms: number) => new Promise<null>((resolve) => setTimeout(() => resolve(null), ms).unref())

type Speaker = { slug: string; voice: string | null }
const voiceOf = ({ slug, voice }: Speaker) => voice ?? VOICES[slug]

export const canRecord = (spirit: Speaker) => env.voiceNotes && Boolean(voiceOf(spirit))

/** Null when the voice is slow or down. The reply is then sent as text. */
export async function recordNote(spirit: Speaker, text: string): Promise<Recording | null> {
  const done = new AbortController()
  const signal = AbortSignal.any([done.signal, AbortSignal.timeout(RECORD_MS)])
  const take = async (attempt: number) => toMp3(await speak(text, { apiKey: env.chutesApiKey!, voice: voiceOf(spirit), signal, withinMs: RECORD_MS, attempt, book: bookMedia }))
  try {
    const first = take(0)
    const second = Promise.race([first.catch(() => sleep(BREATH_MS)), sleep(SECOND_TAKE_MS)]).then((early) => early ?? take(1))
    return await Promise.any([first, second])
  } catch (error) {
    const reasons = error instanceof AggregateError ? error.errors : [error]
    console.warn(`[voice] ${reasons.map((reason) => (reason instanceof Error ? reason.message : reason)).join('; ')}`)
    return null
  } finally {
    done.abort()
  }
}

export async function readVoiceNote(user: User, messageId: string): Promise<Uint8Array<ArrayBuffer>> {
  const note = await db.voiceNote.findFirst({ where: { messageId, message: { match: { userId: user.id } } } })
  if (!note) throw new ApiError(404, 'voice_gone', 'That voice note is gone.')
  return note.audio
}
