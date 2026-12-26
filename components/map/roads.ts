/**
 * The roads, and how to get from one place to another along them. Apart from the drawing in
 * city.tsx, because the browser needs these for whatever moves.
 */
export type Point = [number, number]

export type Road = { name?: string; from?: string; path: Point[] }
export const MAIN: Road[] = [
  { name: 'Long Road', from: '30%', path: [[-60, 604], [40, 602], [130, 594], [250, 585], [390, 596], [520, 590], [640, 540], [760, 500], [880, 475], [1000, 485]] },
  { name: 'Ring Road', from: '62%', path: [[1000, 485], [1055, 420], [1045, 300], [965, 200], [820, 150], [660, 150], [500, 168], [350, 205], [225, 285], [172, 385], [185, 500], [250, 585]] },
  { name: 'Lantern Road', from: '62%', path: [[520, 590], [508, 690], [484, 740]] },
  { name: 'Orchard Way', from: '14%', path: [[760, 500], [806, 610], [816, 740]] },
]
export const LANES: Road[] = [
  { name: 'Hill Road', from: '20%', path: [[880, 475], [912, 412], [985, 385], [962, 330], [890, 318], [820, 330], [770, 292], [800, 240], [870, 222], [905, 178]] },
  { path: [[820, 330], [796, 372], [730, 420], [700, 520]] },
  { path: [[770, 292], [720, 250], [690, 214], [660, 150]] },
  { name: 'Wood Lane', from: '20%', path: [[350, 205], [400, 262], [500, 262], [580, 232], [660, 150]] },
  { path: [[500, 262], [560, 330], [552, 410], [596, 470], [640, 540]] },
  { path: [[640, 540], [604, 610], [600, 690], [660, 728], [730, 700], [806, 610]] },
  { name: 'Farm Road', from: '26%', path: [[1000, 485], [1030, 570], [1010, 660], [920, 700], [816, 740]] },
  { path: [[880, 475], [900, 560], [1010, 660]] },
  { path: [[250, 585], [190, 640], [232, 716], [340, 752], [484, 740]] },
]
/** Side streets between the houses of The Corner. The grid is drawn already, so these are only for walking. */
const FOOT: Road[] = [
  { path: [[235, 385], [250, 452], [300, 505], [392, 514], [490, 520], [520, 590]] },
  { path: [[425, 395], [418, 452], [392, 514]] },
  { path: [[235, 385], [330, 390], [425, 395]] },
  { path: [[425, 395], [418, 330], [400, 262]] },
  { path: [[490, 520], [530, 470], [552, 410]] },
  { path: [[738, 592], [760, 500]] },
  { path: [[850, 262], [890, 318]] },
  { path: [[300, 505], [294, 548], [250, 585]] },
]
/** The railway. */
export const TRACK: Point[] = [[246, 372], [330, 318], [430, 306], [540, 200], [700, 118], [880, 128], [1010, 220], [1078, 350], [1046, 520], [960, 620], [842, 690], [700, 716]]

const STEPS = 10
/** A line through every point, rounded off. */
export function smooth(points: Point[]): Point[] {
  const steps: Point[] = []
  for (let index = 0; index + 1 < points.length; index++) {
    const [a, b, c, d] = [points[index - 1] ?? points[index], points[index], points[index + 1], points[index + 2] ?? points[index + 1]]
    for (let step = 0; step < STEPS; step++) {
      const t = step / STEPS
      const mix = (axis: 0 | 1) => 0.5 * (2 * b[axis] + (c[axis] - a[axis]) * t + (2 * a[axis] - 5 * b[axis] + 4 * c[axis] - d[axis]) * t * t + (3 * b[axis] - a[axis] - 3 * c[axis] + d[axis]) * t * t * t)
      steps.push([mix(0), mix(1)])
    }
  }
  return [...steps, points.at(-1)!]
}

type Way = { to: string; length: number; steps: Point[] }
const idOf = ([x, y]: Point) => `${x},${y}`
const between = ([ax, ay]: Point, [bx, by]: Point) => Math.hypot(ax - bx, ay - by)
export const lengthOf = (steps: readonly Point[]) => steps.slice(1).reduce((sum, at, index) => sum + between(at, steps[index]), 0)
/** Farther apart than this, a road that ends near another one does not join it. */
const JOINS = 70

function survey() {
  const corners = new Map<string, Point>()
  const ways = new Map<string, Way[]>()
  const link = (from: Point, to: Point, steps: Point[]) => {
    const length = lengthOf(steps)
    for (const [start, end, line] of [[from, to, steps], [to, from, steps.toReversed()]] as const) {
      corners.set(idOf(start), start)
      ways.set(idOf(start), [...(ways.get(idOf(start)) ?? []), { to: idOf(end), length, steps: line }])
    }
  }
  const roads = [...MAIN, ...LANES, ...FOOT]
  for (const { path } of roads) {
    const steps = smooth(path)
    for (let index = 0; index + 1 < path.length; index++) link(path[index], path[index + 1], steps.slice(index * STEPS, (index + 1) * STEPS + 1))
  }
  // Some lanes stop just short of the road they lead to.
  for (const { path } of roads) {
    for (const end of [path[0], path.at(-1)!]) {
      if (ways.get(idOf(end))!.length > 1) continue
      const near = [...corners.values()].filter((at) => !path.some((own) => idOf(own) === idOf(at))).sort((a, b) => between(a, end) - between(b, end))[0]
      if (near && between(near, end) < JOINS) link(end, near, [end, near])
    }
  }
  return { corners, ways }
}
let surveyed: ReturnType<typeof survey> | undefined

/** The way there on foot: to the nearest corner, along the roads, and from the last corner to the door. */
export function routeBetween(from: Point, to: Point): Point[] {
  const { corners, ways } = (surveyed ??= survey())
  const nearest = (at: Point) => idOf([...corners.values()].reduce((best, corner) => (between(corner, at) < between(best, at) ? corner : best)))
  const [start, goal] = [nearest(from), nearest(to)]
  const far = new Map([[start, 0]])
  const came = new Map<string, { from: string; steps: Point[] }>()
  const open = new Set([start])
  while (open.size) {
    const here = [...open].reduce((best, id) => (far.get(id)! < far.get(best)! ? id : best))
    if (here === goal) break
    open.delete(here)
    for (const { to: next, length, steps } of ways.get(here)!) {
      const total = far.get(here)! + length
      if (total >= (far.get(next) ?? Infinity)) continue
      far.set(next, total)
      came.set(next, { from: here, steps })
      open.add(next)
    }
  }
  if (!far.has(goal)) return [from, to]
  let line: Point[] = []
  for (let at = goal; at !== start; ) {
    const step = came.get(at)!
    line = [...step.steps, ...line]
    at = step.from
  }
  const onRoad = line.length ? line : [corners.get(start)!]
  // Two doors on the same corner: straight across.
  if (between(from, to) <= between(from, onRoad[0]) + between(onRoad.at(-1)!, to)) return [from, to]
  return [from, ...onRoad, to].filter((at, index, all) => !index || between(at, all[index - 1]) > 0.5)
}
