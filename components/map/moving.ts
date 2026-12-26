import type { Point } from '@/components/map/roads'
import { SHEET } from '@/components/map/sheet'

/**
 * Everything that moves on the map moves with this. The sheet is a size container, so cqw is a
 * share of its width, and what is on its way stays on the road when the map is zoomed.
 */
const share = (units: number) => `${((units / SHEET.width) * 100).toFixed(3)}cqw`
export const shift = ([x, y]: Point) => `translate(${share(x)}, ${share(y)})`

/** Keyframes at an even speed along a line. `from` is where the element sits. `turns`: it points where it goes. */
export function along(line: readonly Point[], { from = [0, 0], turns = false, beside = 0 }: { from?: Point; turns?: boolean; /** Keeps to one side of the road. */ beside?: number } = {}): Keyframe[] {
  const gone = line.map(() => 0)
  for (let index = 1; index < line.length; index++) gone[index] = gone[index - 1] + Math.hypot(line[index][0] - line[index - 1][0], line[index][1] - line[index - 1][1])
  const total = gone.at(-1) || 1
  let heading = 0
  return line.map(([x, y], index) => {
    const [before, after] = [line[Math.max(0, index - 1)], line[Math.min(line.length - 1, index + 1)]]
    const wanted = Math.atan2(after[1] - before[1], after[0] - before[0])
    // The short way round, or it would spin once when the angle passes half a turn.
    heading = index ? heading + Math.atan2(Math.sin(wanted - heading), Math.cos(wanted - heading)) : wanted
    const at: Point = [x - from[0] - Math.sin(heading) * beside, y - from[1] + Math.cos(heading) * beside]
    return { offset: gone[index] / total, transform: `${shift(at)}${turns ? ` rotate(${heading.toFixed(3)}rad)` : ''}` }
  })
}

export const prefersStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches
