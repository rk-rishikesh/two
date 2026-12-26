import { LANES, MAIN, smooth, TRACK, type Point } from '@/components/map/roads'
import { SHEET } from '@/components/map/sheet'
import { DISTRICT_IDS, DISTRICTS } from '@/lib/districts'

/**
 * The island, drawn once on the server as a map: a coast, woods, fields and a hill, big roads
 * between the districts, and a street grid with buildings inside each. Everything of one kind is
 * one path, so a thousand buildings are one element. Colours are variables: see .town in globals.css.
 */

const NORTH: Point[] = [[120, 330], [190, 210], [330, 140], [500, 95], [700, 70], [900, 100], [1050, 200], [1105, 350], [1070, 500], [1110, 640], [1010, 740], [870, 765], [720, 735], [570, 800], [410, 805], [270, 770], [150, 690], [95, 560], [135, 450]]
const ROCK: Point[] = [[1118, 782], [1146, 772], [1160, 800], [1138, 824], [1110, 812]]
const ISLET: Point[] = [[42, 850], [84, 832], [104, 868], [82, 912], [40, 904]]

const STREAM: Point[] = [[640, 330], [618, 400], [660, 470], [700, 560], [688, 640], [650, 700], [640, 800]]
const LAKE: Point[] = [[592, 290], [640, 272], [686, 296], [680, 344], [632, 362], [590, 336]]
const PARK: Point[] = [[588, 604], [640, 566], [716, 572], [748, 640], [724, 700], [650, 724], [596, 690]]

/** Where the houses are. `turn` is which way the streets run. */
const TOWNS: { area: Point[]; turn: number; cell: [number, number] }[] = [
  { area: [[178, 372], [250, 318], [390, 326], [500, 346], [556, 430], [580, 540], [560, 640], [530, 760], [400, 782], [280, 742], [196, 660], [172, 520]], turn: 0.1, cell: [44, 29] },
  { area: [[740, 330], [830, 336], [900, 392], [856, 446], [760, 470], [724, 410]], turn: -0.35, cell: [38, 27] },
]
const FIELDS: Point[][] = [[[830, 520], [1000, 520], [1070, 640], [1000, 715], [850, 725]], [[200, 250], [330, 190], [420, 220], [360, 300], [240, 310]]]
const WOODS: Point[][] = [
  [[400, 140], [560, 104], [640, 170], [580, 270], [470, 250], [390, 210]],
  [[720, 100], [900, 116], [1010, 210], [1060, 330], [990, 300], [900, 190], [780, 180]],
  [[588, 380], [700, 380], [740, 470], [660, 520], [600, 470]],
  [[1020, 380], [1080, 380], [1060, 470], [1010, 460]],
]
const HILL: Point = [870, 272]
const BEACHES: { near: Point; reach: number }[] = [
  { near: [100, 520], reach: 150 }, { near: [1100, 600], reach: 120 }, { near: [300, 150], reach: 90 },
]
const PIERS: Point[][] = [[[640, 800], [648, 836]], [[330, 780], [322, 828]]]
/** Kept clear for the places people know. */
const KNOWN: Point[] = [[300, 505], [425, 395], [490, 520], [235, 385], [255, 672], [790, 395], [395, 640], [452, 728], [345, 752]]

/** Integer arithmetic only, so every engine draws the same island. */
function sequence(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}
const next = sequence(19)

const draw = (points: Point[], close = false) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}${close ? 'Z' : ''}`
/** A coast: every stretch is broken in the middle, a little out of line, again and again. */
function rough(area: Point[], times = 4, by = 0.3): Point[] {
  let line = area
  for (let round = 0; round < times; round++) {
    line = line.flatMap((from, index): Point[] => {
      const to = line[(index + 1) % line.length]
      const push = (next() - 0.5) * by
      return [from, [(from[0] + to[0]) / 2 - (to[1] - from[1]) * push, (from[1] + to[1]) / 2 + (to[0] - from[0]) * push]]
    })
  }
  return line
}
function distance([x, y]: Point, line: Point[]) {
  let best = Infinity
  for (let index = 0; index + 1 < line.length; index++) {
    const [[ax, ay], [bx, by]] = [line[index], line[index + 1]]
    const [dx, dy] = [bx - ax, by - ay]
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)))
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy))
  }
  return best
}
function inside([x, y]: Point, area: Point[]) {
  let hit = false
  for (let i = 0, j = area.length - 1; i < area.length; j = i++) {
    const [xi, yi] = area[i]
    const [xj, yj] = area[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}

function build() {
  const coast = rough(NORTH)
  const main = MAIN.map((road) => ({ ...road, steps: smooth(road.path) }))
  const lanes = LANES.map((road) => ({ ...road, steps: smooth(road.path) }))
  const stream = smooth(STREAM)
  const park = rough(PARK, 3, 0.2)
  const woods = WOODS.map((area) => rough(area, 4, 0.45))
  const dry = (at: Point, room: number) => distance(at, stream) > room && !inside(at, park) && inside(at, coast)
  const clearOfRoads = (at: Point, room: number) => main.every(({ steps }) => distance(at, steps) > room + 5) && lanes.every(({ steps }) => distance(at, steps) > room + 2)

  let streets = ''
  let avenues = ''
  let windows = ''
  const roofs = ['', '', '']
  const box = (x: number, y: number, wide: number, deep: number, cos: number, sin: number) => {
    const n = (value: number) => +value.toFixed(1)
    return `M${n(x)} ${n(y)}l${n(wide * cos)} ${n(wide * sin)}l${n(-deep * sin)} ${n(deep * cos)}l${n(-wide * cos)} ${n(-wide * sin)}z`
  }
  const areas = TOWNS.map(({ area, turn, cell: [wide, deep] }) => {
    const outline = rough(area, 3, 0.18)
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    const middle: Point = [area.reduce((sum, [x]) => sum + x, 0) / area.length, area.reduce((sum, [, y]) => sum + y, 0) / area.length]
    const place = (x: number, y: number): Point => [middle[0] + x * cos - y * sin, middle[1] + x * sin + y * cos]
    const free = (at: Point) => inside(at, outline) && dry(at, 9)
    const line = (across: boolean, offset: number, wideStreet: boolean) => {
      let start: Point | null = null
      let last: Point | null = null
      for (let along = -330; along <= 330; along += 5) {
        const at = across ? place(along, offset) : place(offset, along)
        if (free(at)) {
          start ??= at
          last = at
          continue
        }
        if (start && last && start !== last) {
          const run = draw([start, last])
          if (wideStreet) avenues += run
          else streets += run
        }
        start = null
      }
    }
    for (let index = -10; index <= 10; index++) {
      line(false, index * wide, index % 4 === 0)
      line(true, index * deep, index % 5 === 0)
    }
    for (let column = -10; column < 10; column++) {
      for (let row = -13; row < 13; row++) {
        // One block: one big building, or a few side by side.
        const count = next() < 0.18 ? 1 : 2 + Math.floor(next() * 2)
        const room = (wide - 7) / count
        for (let index = 0; index < count; index++) {
          const [w, d] = [room - 1.6 - next() * 2, (deep - 7) * (0.6 + next() * 0.4)]
          const [x, y] = [column * wide + 3.5 + index * room, row * deep + 3.5]
          const centre = place(x + w / 2, y + d / 2)
          if (next() < 0.07 || ![place(x, y), place(x + w, y), place(x + w, y + d), place(x, y + d)].every(free) || !clearOfRoads(centre, Math.min(w, d) / 2 + 2)) continue
          if (KNOWN.some((known) => Math.hypot(centre[0] - known[0], centre[1] - known[1]) < 15)) continue
          roofs[Math.floor(next() * 3)] += box(...place(x, y), w, d, cos, sin)
          if (next() < 0.42) windows += `M${centre[0].toFixed(1)} ${centre[1].toFixed(1)}h.01`
        }
      }
    }
    return draw(outline, true)
  })

  // Houses along the lanes, outside the districts.
  for (const { steps } of lanes) {
    for (let index = 2; index + 1 < steps.length; index += 2) {
      const [[ax, ay], [bx, by]] = [steps[index], steps[index + 1]]
      const angle = Math.atan2(by - ay, bx - ax)
      const side = next() < 0.5 ? -1 : 1
      const at: Point = [ax - Math.sin(angle) * 13 * side, ay + Math.cos(angle) * 13 * side]
      if (next() < 0.35 || !dry(at, 14) || !clearOfRoads(at, 7) || TOWNS.some(({ area }) => inside(at, area)) || inside(at, LAKE)) continue
      roofs[Math.floor(next() * 3)] += box(at[0] - 4, at[1] - 3, 9 + next() * 4, 7, Math.cos(angle), Math.sin(angle))
      if (next() < 0.6) windows += `M${at[0].toFixed(1)} ${at[1].toFixed(1)}h.01`
    }
  }

  let trees = ''
  for (let index = 0; index < 2600; index++) {
    const at: Point = [90 + next() * 1020, 70 + next() * 790]
    const wooded = woods.some((area) => inside(at, area))
    if (!wooded && !inside(at, park) && next() > 0.05) continue
    if (!inside(at, coast) || inside(at, LAKE) || distance(at, stream) < 8 || !clearOfRoads(at, 3) || TOWNS.some(({ area }) => inside(at, area))) continue
    trees += `M${at[0].toFixed(0)} ${at[1].toFixed(0)}h.01`
  }

  const fields = ['', '']
  FIELDS.forEach((area, which) => {
    const turn = which ? -0.4 : 0.25
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    for (let column = -4; column < 5; column++) {
      for (let row = -5; row < 6; row++) {
        const [x, y] = [area[0][0] + 90 + column * 46, area[0][1] + 90 + row * 32]
        const at: Point = [x * 1 + row * -8, y + column * 10]
        if (!inside([at[0] + 20, at[1] + 14], area) || !inside(at, area)) continue
        fields[(column + row) & 1] += box(at[0], at[1], 40, 27, cos, sin)
      }
    }
  })

  const sand = BEACHES.map(({ near, reach }) => {
    const line = coast
    // Start where the beach is not, so it is one stretch even across the end of the list.
    const away = line.findIndex((at) => Math.hypot(at[0] - near[0], at[1] - near[1]) > reach)
    const stretch = [...line.slice(away), ...line.slice(0, away)].filter((at) => Math.hypot(at[0] - near[0], at[1] - near[1]) <= reach)
    return stretch.length ? draw(stretch) : ''
  }).join('')

  const contours = [150, 124, 99, 75, 52, 30].map((reach, index) =>
    draw(rough(Array.from({ length: 10 }, (_, step): Point => {
      const angle = (step / 10) * Math.PI * 2
      const wobble = reach * (1 + 0.13 * Math.sin(step * 2.1 + index * 0.35))
      return [HILL[0] + Math.cos(angle) * wobble, HILL[1] + Math.sin(angle) * wobble * 0.82]
    }), 3, 0.22), true),
  )
  return {
    coast: draw(coast, true), rocks: draw(rough(ROCK, 3), true) + draw(rough(ISLET, 3), true),
    main, lanes, streets, avenues, areas, roofs, windows, trees, fields, sand, contours, stream: draw(stream), lake: draw(rough(LAKE, 3, 0.3), true), park: draw(park, true),
    woods: woods.map((area) => draw(area, true)).join(''), track: draw(smooth(TRACK)),
  }
}
const TOWN = build()
const GLOW: Record<(typeof DISTRICT_IDS)[number], [number, number, number]> = { CORNER: [370, 530, 260], OBSERVATORY: [860, 300, 220] }
const NAMES: { text: string; at: Point; water?: true; small?: true; turn?: number }[] = [
  { text: 'Nineteen Bay', at: [330, 868], water: true, turn: -2 }, { text: 'The Quiet Sea', at: [600, 34], water: true }, { text: 'Mirror Lake', at: [638, 318], water: true, small: true },
  { text: 'Old Wood', at: [486, 220] }, { text: 'Star Hill', at: [905, 215] }, { text: 'Low Fields', at: [935, 622] }, { text: 'Gull Island', at: [72, 936], small: true }, { text: 'Lantern Rock', at: [1130, 846], small: true },
  { text: 'to everywhere else', at: [62, 582], water: true, small: true, turn: -1 }, { text: 'East Sands', at: [1120, 560], small: true, turn: 78 },
]

export function City() {
  return (
    <svg aria-hidden viewBox={`0 0 ${SHEET.width} ${SHEET.height}`} className="absolute inset-0 size-full">
      <defs>
        {DISTRICT_IDS.map((id) => (
          <radialGradient key={id} id={`glow-${id}`}>
            <stop offset="0" stopColor={DISTRICTS[id].color} stopOpacity="0.3" />
            <stop offset="1" stopColor={DISTRICTS[id].color} stopOpacity="0" />
          </radialGradient>
        ))}
        <path id="land" d={TOWN.coast + TOWN.rocks} />
        {TOWN.main.map(({ steps }, index) => (
          <path key={index} id={`main-${index}`} d={draw(steps)} />
        ))}
        {TOWN.lanes.map(({ steps }, index) => (
          <path key={index} id={`lane-${index}`} d={draw(steps)} />
        ))}
        <clipPath id="ashore">
          <use href="#land" />
        </clipPath>
      </defs>
      <rect width={SHEET.width} height={SHEET.height} fill="var(--sea)" />
      <g fill="none" stroke="var(--shallow)" strokeLinejoin="round">
        <use href="#land" strokeWidth="120" opacity="0.25" />
        <use href="#land" strokeWidth="64" opacity="0.4" />
        <use href="#land" strokeWidth="26" opacity="0.7" />
      </g>
      <path d={TOWN.sand} fill="none" stroke="var(--sand)" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round" />
      <g fill="none" stroke="var(--city)" strokeWidth="9">
        {PIERS.map((pier) => (
          <path key={pier[0].join()} d={draw(pier)} />
        ))}
      </g>
      <use href="#land" fill="var(--land)" stroke="var(--shore)" strokeWidth="2" strokeLinejoin="round" />
      <g clipPath="url(#ashore)">
        {TOWN.fields.map((path, index) => (
          <path key={index} d={path} fill={`var(--field-${index})`} />
        ))}
        <path d={TOWN.woods} fill="var(--wood)" />
        {TOWN.contours.map((path, index) => (
          <path key={index} d={path} fill="var(--hill)" stroke="var(--contour)" strokeWidth="0.8" />
        ))}
        {TOWN.areas.map((path, index) => (
          <path key={index} d={path} fill="var(--city)" />
        ))}
        <path d={TOWN.park} fill="var(--park)" />
        <path d={TOWN.lake} fill="var(--sea)" stroke="var(--shore)" strokeWidth="1.5" />
        <path d={TOWN.stream} fill="none" stroke="var(--sea)" strokeWidth="9" strokeLinecap="round" />
      </g>
      <path d={TOWN.streets} stroke="var(--street)" strokeWidth="2.4" />
      <path d={TOWN.avenues} stroke="var(--street)" strokeWidth="4.4" />
      {TOWN.roofs.map((path, index) => (
        <path key={index} d={path} fill={`var(--roof-${index})`} />
      ))}
      <path d={TOWN.trees} stroke="var(--tree)" strokeWidth="6" strokeLinecap="round" />
      <path d={TOWN.windows} stroke="var(--window)" strokeWidth="2.2" strokeLinecap="round" />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={TOWN.track} stroke="var(--kerb)" strokeWidth="3.6" />
        <path d={TOWN.track} stroke="var(--track)" strokeWidth="1.8" strokeDasharray="7 6" strokeLinecap="butt" />
        {TOWN.lanes.map((_, index) => (
          <use key={index} href={`#lane-${index}`} stroke="var(--kerb)" strokeWidth="6.5" />
        ))}
        {TOWN.lanes.map((_, index) => (
          <use key={index} href={`#lane-${index}`} stroke="var(--lane)" strokeWidth="4" />
        ))}
        {TOWN.main.map((_, index) => (
          <use key={index} href={`#main-${index}`} stroke="var(--kerb)" strokeWidth="13" />
        ))}
        {TOWN.main.map((_, index) => (
          <use key={index} href={`#main-${index}`} stroke="var(--main)" strokeWidth="8.5" />
        ))}
      </g>
      <g className="town-glow">
        {DISTRICT_IDS.map((id) => (
          <circle key={id} cx={GLOW[id][0]} cy={GLOW[id][1]} r={GLOW[id][2]} fill={`url(#glow-${id})`} />
        ))}
      </g>
      <g fill="var(--ink)" fontSize="8.5" fontWeight="700" letterSpacing="0.3" stroke="var(--halo)" strokeWidth="2.6" paintOrder="stroke" strokeLinejoin="round" dominantBaseline="central">
        {TOWN.main.map(({ name, from }, index) => name && <text key={name}><textPath href={`#main-${index}`} startOffset={from}>{name}</textPath></text>)}
        {TOWN.lanes.map(({ name, from }, index) => name && <text key={name} fontSize="7.5"><textPath href={`#lane-${index}`} startOffset={from}>{name}</textPath></text>)}
        {NAMES.map(({ text, at, water, small, turn = 0 }) => (
          <text key={text} transform={`translate(${at.join(' ')}) rotate(${turn})`} textAnchor="middle" fontSize={small ? 9.5 : 14} fontStyle={water ? 'italic' : undefined} fontWeight={water ? 500 : 700} letterSpacing={water && !small ? 3 : 0.6} fill={water ? 'var(--sea-ink)' : undefined} stroke={water ? 'none' : undefined}>
            {text}
          </text>
        ))}
      </g>
    </svg>
  )
}
