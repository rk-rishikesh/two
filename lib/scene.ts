import { PLACE_IDS, PLACES, type PlaceId } from '@/lib/town'
import type { DistrictId } from '@/lib/types'

/** Who says a line that nobody says: what can be seen happening. */
export const NARRATOR = '*'

/** Where a scene can happen that is not on the map, because nobody is ever simply there. */
const ELSEWHERE = {
  home: { name: 'Home', district: 'CORNER', look: 'a small, cosy living room in an ordinary flat, with a sofa, a lamp and a window' },
  yours: { name: 'Your place', district: 'CORNER', look: 'a small, cosy living room in an ordinary flat, with a sofa, a lamp and a window' },
  road: { name: 'Long Road', district: 'CORNER', look: 'an empty small-town road at night with street lamps, seen from the middle of the lane' },
  coast: { name: 'The Coast', district: 'CORNER', look: 'a quiet stony coast with a low sea wall and calm water' },
} as const satisfies Record<string, { name: string; district: DistrictId; look: string }>

export type SpotId = PlaceId | keyof typeof ELSEWHERE
export const ELSEWHERE_IDS = Object.keys(ELSEWHERE) as (keyof typeof ELSEWHERE)[]
export const SPOT_IDS: readonly SpotId[] = [...PLACE_IDS, ...ELSEWHERE_IDS]
export const isSpot = (id: unknown): id is SpotId => SPOT_IDS.includes(id as SpotId)

/** `host`: whose home it is. */
export function spotOf(id: SpotId, host?: string): { name: string; district: DistrictId; look: string; picture: string } {
  const spot = id in PLACES ? PLACES[id as PlaceId] : ELSEWHERE[id as keyof typeof ELSEWHERE]
  return { name: id === 'home' && host ? `${host}’s place` : spot.name, district: spot.district, look: spot.look, picture: `/media/places/${id === 'yours' ? 'home' : id}.webp` }
}
