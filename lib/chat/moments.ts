import type { Line } from '@/lib/chat/prompt'

const DAY_MS = 86_400_000
/** The first few lines decide whether someone stays. */
const FIRST_LINES = 3

/** Things people say when a stock answer would hurt. Misses only cost a better reply, so it stays short. */
const HEAVY =
  /\b(?:died|passed away|funeral|grie(?:f|ving)|cancer|hospital|diagnos\w+|miscarriage|divorc\w+|broke up|break ?up|dumped me|left me|cheated on me|got fired|lost my (?:job|mum|mom|dad|wife|husband|brother|sister|son|daughter|friend|dog|cat)|lonely|so alone|depress\w+|anxious|anxiety|panic attack|can(?:'|’)?t stop crying|crying|heartbroken|terrified|i(?:'|’)?m scared|so scared|ashamed|hate myself|i give up|burn(?:ed|t) out|never told anyone|proud of (?:me|myself)|i love you|got engaged|i(?:'|’)?m pregnant|i got the job)\b/i

export const isHeavy = (text: string) => HEAVY.test(text)

/** Whether this reply deserves the good model. */
export function isMoment({ history, turnCount, metAt, now }: { history: readonly Line[]; turnCount: number; metAt: Date; now: Date }): boolean {
  if (turnCount <= FIRST_LINES && now.getTime() - metAt.getTime() < DAY_MS) return true
  const last = history.at(-1)
  if (last?.role !== 'user') return false
  if (isHeavy(last.text)) return true
  // Three cards turned over: the reading is what they came for.
  const before = history.at(-2)
  return before?.kind === 'cards' && before.opened && before.text.includes('; ')
}
