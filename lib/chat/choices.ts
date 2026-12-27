import { lineOf, NIGHT_SPOTS } from '@/lib/after-dark'
import type { Line } from '@/lib/chat/prompt'
import { classify, goesTooFar, mentionsMinor } from '@/lib/safety/rules'
import type { MovesDto } from '@/lib/types'

/** Ideas, when they are asked for. */
export const IDEAS = 3
/** Ways to answer an invitation. */
const WAYS = 2

const GENTLE = ['Sit quietly for a minute', 'Take a slow breath', 'Look out at the night for a while']

/** From the place itself, and not the same one twice. */
export function readyMoves(history: readonly Line[], spot: keyof typeof NIGHT_SPOTS, gentle = false): string[] {
  if (gentle) return GENTLE
  const done = new Set(history.filter(({ role }) => role === 'user').map(({ text }) => text))
  const fresh = NIGHT_SPOTS[spot].todo.filter((text) => !done.has(lineOf(text)))
  return (fresh.length ? fresh : [...NIGHT_SPOTS[spot].todo]).slice(0, IDEAS)
}

/**
 * Whether this can be a moment at all. Not before they have said something in words of their own since
 * the last button, or an evening would be one button after another.
 */
export function mayBeMoment(history: readonly Line[]): boolean {
  const mine = history.filter(({ role }) => role === 'user')
  return mine.length > 0 && !mine.slice(-2).some(({ text }) => /^\*[^*]+\*$/.test(text.trim()))
}

const SMALL = new Set('a an and the to your my for of with on in at two one'.split(' '))
const wordsOf = (move: string) => move.split(/[^a-zA-Z]+/).filter((word) => word.length > 2 && !/^[A-Z]/.test(word) && !SMALL.has(word))
const sameThing = (move: string, other: string) => move === other || wordsOf(move).some((word) => wordsOf(other).includes(word))

const WANTS_TO_PLAY = /\b(?:let['’]?s|wanna|want to|can we|shall we|ready to|i['’]?ll)\b[^.?!]*\b(?:play|bet|spin)\b|\bdeal me in\b/i
const ASKS_TO_PLAY = /\bred or black\b|\bplace your (?:bets?|chips)\b|\bdeal you in\b|\b(?:make|what(?:['’]s| is)) your bet\b/i
/** Then the real table is what comes next, whatever anybody else makes of it. */
export const isTimeToPlay = (history: readonly Line[]) => WANTS_TO_PLAY.test(history.findLast(({ role }) => role === 'user')?.text ?? '') || ASKS_TO_PLAY.test(history.at(-1)?.text ?? '')

/** What of an answer can be used. Only ever things to do: what the user says is theirs to say. */
export function readMoves(answer: string, most = WAYS): MovesDto {
  const lines = answer.split('\n').map((line) => line.trim())
  const moves = lines.flatMap((line) => {
    const found = /^\W*(?:\d+[.)]\s*)?\**DO\**:\**\s*(.+)$/i.exec(line)
    if (!found) return []
    const text = found[1].replace(/[*“”"]/g, '').replace(/\s*[—–]\s*/g, ', ').replace(/[.!]+$/, '').trim()
    // Not everybody here is a he or a she, and a button that guesses is worse than a name.
    if (/\b(?:he|him|his|she|her|hers)\b/i.test(text)) return []
    // Words put in their mouth, dressed up as something to do.
    if (/^(?:say|tell|reply|answer|admit|confess|compliment)\b/i.test(text)) return []
    if (text.length < 2 || text.length > 70 || goesTooFar(text) || mentionsMinor(text) || classify(text).verdict !== 'allow') return []
    return [text[0].toUpperCase() + text.slice(1)]
  })
  // "Take Ines's hand" and "Offer Ines your hand" are one button.
  const apart = moves.filter((move, index) => !moves.slice(0, index).some((other) => sameThing(move, other)))
  return { moves: apart.slice(0, most), play: lines.some((line) => /^\W*PLAY\W*$/i.test(line)) }
}
