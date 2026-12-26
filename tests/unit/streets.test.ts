import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { along } from '@/components/map/moving'
import { lengthOf, routeBetween, type Point } from '@/components/map/roads'
import { SPEECH, speechLine } from '@/lib/speech'
import { LIVES } from '@/lib/life/lives'
import { PLACE_IDS, PLACES } from '@/lib/town'

const doorOf = (id: keyof typeof PLACES): Point => [PLACES[id].x, PLACES[id].y]

describe('walking through town', () => {
  it('gets from every place to every other along the streets', () => {
    for (const from of PLACE_IDS) {
      for (const to of PLACE_IDS) {
        const line = routeBetween(doorOf(from), doorOf(to))
        expect(line[0]).toEqual(doorOf(from))
        expect(line.at(-1)).toEqual(doorOf(to))
        if (from === to) continue
        const straight = Math.hypot(PLACES[from].x - PLACES[to].x, PLACES[from].y - PLACES[to].y)
        // Nobody takes a tour of the island to get next door.
        expect(lengthOf(line), `${from} to ${to}`).toBeLessThan(Math.max(420, straight * 2.6))
        // A long leg off the road would mean two streets that should meet do not.
        const longest = Math.max(...line.slice(1).map((at, index) => Math.hypot(at[0] - line[index][0], at[1] - line[index][1])))
        expect(longest, `${from} to ${to}`).toBeLessThan(170)
      }
    }
  })

  it('moves at an even speed, and never spins round', () => {
    const frames = along(routeBetween(doorOf('depot'), doorOf('dome')), { turns: true })
    expect(frames[0].offset).toBe(0)
    expect(frames.at(-1)!.offset).toBe(1)
    const angles = frames.map(({ transform }) => Number(/rotate\((-?[\d.]+)rad/.exec(String(transform))![1]))
    for (const [index, angle] of angles.slice(1).entries()) expect(Math.abs(angle - angles[index])).toBeLessThan(Math.PI)
  })
})

describe('how residents sound', () => {
  it('is written for everybody in town, and differs', () => {
    expect(Object.keys(SPEECH).sort()).toEqual(Object.keys(LIVES).sort())
    expect(new Set(Object.values(SPEECH).map(({ how }) => how)).size).toBe(16)
    expect(speechLine('walt', 'Walt')).toContain('Now then.')
    expect(speechLine('somebody-made', 'Ana')).toBe('')
  })

  it('reaches every prompt they speak in', () => {
    for (const file of ['lib/chat/index.ts', 'lib/first-texts.ts', 'lib/hello.ts', 'lib/tables.ts', 'lib/life/writer.ts']) expect(readFileSync(file, 'utf8')).toContain('speechLine(')
  })
})
