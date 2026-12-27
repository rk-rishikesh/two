import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { NIGHT_ISLAND, SHEET } from '@/components/map/sheet'
import { seedSpirits } from '@/prisma/spirits'
import { crowdByNight } from '@/prisma/crowd'
import { nightfolk } from '@/prisma/nightfolk'
import { SPEECH, speechLine } from '@/lib/speech'
import { LIVES } from '@/lib/life/lives'
import { PLACE_IDS, PLACES } from '@/lib/town'

describe('the painted town', () => {
  it('has room for the people at every place', () => {
    for (const one of PLACE_IDS) {
      const { x, y } = PLACES[one]
      expect(x > 60 && x < 1140 && y > 100 && y < SHEET.height - 100, one).toBe(true)
      for (const other of PLACE_IDS) if (one < other) expect(Math.hypot(x - PLACES[other].x, y - PLACES[other].y), `${one} and ${other}`).toBeGreaterThan(95)
    }
  })
  it('has After Dark across the water, and all of it on the map', () => {
    expect(NIGHT_ISLAND.x - NIGHT_ISLAND.width / 2).toBeGreaterThan(1200)
    expect(NIGHT_ISLAND.x + NIGHT_ISLAND.width / 2).toBeLessThan(SHEET.width)
  })
})

describe('how residents sound', () => {
  it('is written for everybody, and differs', () => {
    expect(Object.keys(SPEECH).sort()).toEqual([...Object.keys(LIVES), ...nightfolk.map(({ slug }) => slug)].sort())
    // Everybody has their own, and the crowd from the club has the same one by day and by night.
    expect(new Set(Object.values(SPEECH).map(({ how }) => how)).size).toBe(seedSpirits.length + nightfolk.length - crowdByNight.length)
    expect(speechLine('walt', 'Walt')).toContain('Now then.')
    expect(speechLine('somebody-made', 'Ana')).toBe('')
    // How they type is only for what they type, and somebody made in the app always types the same way.
    expect(speechLine('walt', 'Walt')).not.toContain('TYPES')
    expect(speechLine('walt', 'Walt', { typed: true })).toContain('one finger')
    expect(speechLine('somebody-made', 'Ana', { typed: true })).toMatch(/^HOW ANA TYPES: ./)
    expect(speechLine('somebody-made', 'Ana', { typed: true })).toBe(speechLine('somebody-made', 'Ana', { typed: true }))
    for (const { slug, name } of seedSpirits) expect(speechLine(slug, name, { typed: true }), name).toMatch(/TYPES:[^]*IS LIKE:/)
  })

  it('reaches every prompt they speak in', () => {
    for (const file of ['lib/chat/index.ts', 'lib/first-texts.ts', 'lib/hello.ts', 'lib/tables.ts', 'lib/life/writer.ts']) expect(readFileSync(file, 'utf8')).toContain('speechLine(')
  })
})
