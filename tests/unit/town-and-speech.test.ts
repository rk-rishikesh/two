import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { SHEET } from '@/components/map/sheet'
import { SPEECH, speechLine } from '@/lib/speech'
import { LIVES } from '@/lib/life/lives'
import { PLACE_IDS, PLACES } from '@/lib/town'

describe('the painted town', () => {
  it('has room for the people at every place', () => {
    for (const one of PLACE_IDS) {
      const { x, y } = PLACES[one]
      expect(x > 60 && x < SHEET.width - 60 && y > 100 && y < SHEET.height - 100, one).toBe(true)
      for (const other of PLACE_IDS) if (one < other) expect(Math.hypot(x - PLACES[other].x, y - PLACES[other].y), `${one} and ${other}`).toBeGreaterThan(95)
    }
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
