import { lineOf, NIGHT_SPOTS } from '@/lib/after-dark'
import type { Line } from '@/lib/chat/prompt'
import { classify, goesTooFar, mentionsMinor } from '@/lib/safety/rules'
import type { MoveDto } from '@/lib/types'

export const COUNT = 3

const GENTLE: readonly MoveDto[] = [
  { act: true, text: 'Sit quietly for a minute' },
  { act: false, text: 'It helps to talk to you' },
  { act: false, text: 'Can we talk about something else?' },
]

/** From the place itself, and not the same one twice. */
export function readyMoves(history: readonly Line[], spot: keyof typeof NIGHT_SPOTS, gentle = false): MoveDto[] {
  if (gentle) return [...GENTLE]
  const said = new Set(history.filter(({ role }) => role === 'user').map(({ text }) => text))
  const { todo, starters } = NIGHT_SPOTS[spot]
  const left = (moves: MoveDto[]) => {
    const fresh = moves.filter((move) => !said.has(lineOf(move)))
    return fresh.length ? fresh : moves
  }
  const does = left(todo.map((text) => ({ act: true, text })))
  const says = left(starters.map((text) => ({ act: false, text })))
  return [does[0], ...says, ...does.slice(1)].slice(0, COUNT)
}

/** What of it can be used. */
export function readMoves(answer: string): MoveDto[] {
  const moves = answer.split('\n').flatMap((line): MoveDto[] => {
    const found = /^\W*(?:\d+[.)]\s*)?\**(DO|SAY)\**:\**\s*(.+)$/i.exec(line.trim())
    if (!found) return []
    const act = found[1].toUpperCase() === 'DO'
    const plain = found[2].replace(/[*“”"]/g, '').replace(/\s*[—–]\s*/g, ', ').trim()
    const text = act ? plain.replace(/[.!]+$/, '') : plain
    // Not everybody here is a he or a she, and a button that guesses is worse than a name.
    if (act && /\b(?:he|him|his|she|her|hers)\b/i.test(text)) return []
    if (text.length < 2 || text.length > 80 || goesTooFar(text) || mentionsMinor(text) || classify(text).verdict !== 'allow') return []
    return [{ act, text: text[0].toUpperCase() + text.slice(1) }]
  })
  return moves.filter((move, index) => moves.findIndex(({ text }) => text === move.text) === index).slice(0, COUNT)
}
