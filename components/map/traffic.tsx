'use client'

import { useEffect, useRef, type CSSProperties } from 'react'
import { along, prefersStill } from '@/components/map/moving'
import { lengthOf, MAIN, smooth, TRACK, type Point } from '@/components/map/roads'
import type { Part } from '@/lib/town'

/** Along the south shore, past the rocks and out to sea. */
const RIVER: Point[] = [[-50, 762], [110, 796], [290, 840], [430, 856], [580, 838], [720, 792], [870, 812], [1010, 818], [1090, 862], [1250, 890]]
const COASTAL: Point[] = [[620, -30], [330, 60], [90, 190], [30, 420], [-50, 560]]

type Vehicle = { kind: 'car' | 'bus' | 'train' | 'boat'; line: Point[]; /** Units of the map per second. */ speed: number; back?: boolean; paint?: string; /** How far along it already is. */ start: number; parts?: readonly Part[] }
const road = (name: string) => smooth(MAIN.find((item) => item.name === name)!.path)
const LONG = road('Long Road')
const RING = road('Ring Road')
const LANTERN = road('Lantern Road')
const ORCHARD = road('Orchard Way')

/** Fewer at night, like anywhere. The bus never stops running. */
const VEHICLES: Vehicle[] = [
  { kind: 'bus', line: [...LONG.slice(0, 41), ...LANTERN], speed: 26, start: 0.2 },
  { kind: 'train', line: smooth(TRACK), speed: 52, start: 0.1 },
  { kind: 'boat', line: smooth(RIVER), speed: 13, start: 0.32 },
  { kind: 'boat', line: smooth(COASTAL), speed: 9, start: 0.4, parts: ['morning', 'day', 'evening'] },
  { kind: 'car', line: LONG, speed: 38, start: 0.35, paint: '#e4574c' },
  { kind: 'car', line: LONG, speed: 33, start: 0.7, back: true, paint: '#f2f2f2', parts: ['morning', 'day', 'evening'] },
  { kind: 'car', line: RING, speed: 36, start: 0.1, paint: '#4c8fe4' },
  { kind: 'car', line: RING, speed: 30, start: 0.55, back: true, paint: '#ffc145', parts: ['morning', 'day', 'evening'] },
  { kind: 'car', line: LANTERN, speed: 31, start: 0.5, back: true, paint: '#7bd39a' },
  { kind: 'car', line: ORCHARD, speed: 34, start: 0.3, paint: '#c08bff', parts: ['evening', 'night'] },
]
const wide = (units: number) => `${(units / 12).toFixed(3)}cqw`

/** Cars, the N19, the train and the ferry. Nobody has to look for the town to be busy. */
export function Traffic({ part }: { part: Part }) {
  return (
    <div aria-hidden data-testid="traffic" className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden">
      {VEHICLES.filter(({ parts }) => !parts || parts.includes(part)).map((vehicle) => (
        <Moving key={`${vehicle.kind}${vehicle.speed}`} {...vehicle} lit={part === 'night' || part === 'evening'} />
      ))}
    </div>
  )
}

function Moving({ kind, line, speed, back, paint, start, lit }: Vehicle & { lit: boolean }) {
  const element = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (prefersStill()) return
    const duration = (lengthOf(line) / speed) * 1000
    const beside = kind === 'car' || kind === 'bus' ? 2.1 : 0
    const moving = element.current!.animate(along(back ? line.toReversed() : line, { turns: true, beside }), { duration, iterations: Infinity, delay: -duration * start })
    return () => moving.cancel()
  }, [kind, line, speed, back, start])
  return (
    <span ref={element} className="absolute top-0 left-0 size-0 will-change-transform">
      <Body kind={kind} paint={paint} lit={lit} />
    </span>
  )
}

/** Drawn pointing right, around the point that follows the road. */
function Body({ kind, paint, lit }: { kind: Vehicle['kind']; paint?: string; lit: boolean }) {
  const box = (length: number, width: number, style?: CSSProperties): CSSProperties => ({ width: wide(length), height: wide(width), left: wide(-length / 2), top: wide(-width / 2), ...style })
  const beam = (from: number, reach: number) =>
    lit && <span className="absolute" style={{ left: wide(from), top: wide(-reach / 4), width: wide(reach), height: wide(reach / 2), background: 'linear-gradient(90deg, rgb(255 240 190 / 0.75), transparent)', clipPath: 'polygon(0 38%, 100% 0, 100% 100%, 0 62%)' }} />
  if (kind === 'train') {
    return [0, 1, 2, 3].map((carriage) => (
      <span key={carriage} className="absolute rounded-[2px]" style={box(13, 5, { left: wide(-6 - carriage * 14.5), background: carriage ? '#dfe5ee' : '#ff5a4d', boxShadow: lit ? 'inset 0 0 0 1px #0006, 0 0 6px #ffd28a' : 'inset 0 0 0 1px #0005' })} />
    ))
  }
  if (kind === 'boat') {
    return (
      <>
        <span className="absolute" style={{ right: wide(5), top: wide(-7), width: wide(34), height: wide(14), background: 'linear-gradient(270deg, rgb(255 255 255 / 0.5), transparent)', clipPath: 'polygon(100% 42%, 0 0, 14% 50%, 0 100%, 100% 58%)' }} />
        <span className="absolute" style={box(20, 8.5, { background: '#fdfdfd', borderRadius: '30% 100% 100% 30% / 50%', boxShadow: lit ? '0 0 10px #ffd28a' : '0 1px 3px #0006' })} />
        <span className="absolute rounded-[2px]" style={box(8, 4.5, { background: lit ? '#ffd28a' : '#ff7a5c' })} />
      </>
    )
  }
  const isBus = kind === 'bus'
  return (
    <>
      {beam(isBus ? 8 : 4, isBus ? 26 : 20)}
      <span className="absolute rounded-[2px]" style={isBus ? box(17, 6.4, { background: '#35a9ff', boxShadow: '0 0 0 1px #0a0a0c, 0 1px 3px #0008' }) : box(8.5, 4.4, { background: paint, boxShadow: '0 0 0 0.75px #0a0a0ccc' })} />
      <span className="absolute rounded-[1px]" style={isBus ? box(11, 3, { background: '#dff1ff' }) : box(3.4, 3, { background: '#12151d' })} />
    </>
  )
}
