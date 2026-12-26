import type { Line } from '@/lib/chat/prompt'
import { isHeavy } from '@/lib/chat/moments'

/** About twenty seconds. Anything longer is easier to read. */
export const MAX_SPOKEN_CHARS = 300
/** Often enough to be a nice surprise. */
const EVERY = 8

const ASKS = /\b(?:voice (?:note|message|memo|msg)s?|hear (?:you(?!r)|your voice)|your voice|say (?:it|that|something) out loud|send (?:me )?(?:a |an )?(?:voice|audio))\b/i
const DECLINES = /\b(?:no|not|stop|don(?:'|’)?t|can(?:'|’)?t|cannot|without|hate|prefer text|instead of)\b[^.!?]{0,40}\b(?:voice|audio|listen|hear)\b/i

export const asksForVoice = (text: string) => ASKS.test(text) && !DECLINES.test(text)

/** Whether this reply is worth saying out loud. */
export function wantsVoice(history: readonly Line[], turnCount: number): boolean {
  const last = history.at(-1)
  if (last?.role !== 'user') return false
  if (asksForVoice(last.text)) return true
  // Someone who cannot listen now does not want to be surprised either.
  const latest = history.findLast((line) => line.role === 'user' && (asksForVoice(line.text) || DECLINES.test(line.text)))
  if (latest && DECLINES.test(latest.text)) return false
  // A reading is long, and people go back to it.
  if (history.at(-2)?.kind === 'cards') return false
  return isHeavy(last.text) || (turnCount > 0 && turnCount % EVERY === 0)
}

/** What can be said. Stage directions and emoji would be read out. */
export const asSpoken = (text: string) =>
  text
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*[^*]*\*/g, ' ')
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu, '')
    .replace(/\s+/g, ' ')
    .replace(/ ([,.!?])/g, '$1')
    .trim()
