import type { DistrictId } from '@/lib/types'

type District = { name: string; line: string; color: string }

export const DISTRICTS: Record<DistrictId, District> = {
  CORNER: { name: 'The Corner', line: 'Somebody’s always up', color: '#ffb53d' },
  OBSERVATORY: { name: 'The Observatory', line: 'Stars, cards and second opinions', color: '#4fd8c8' },
}
export const DISTRICT_IDS = Object.keys(DISTRICTS) as DistrictId[]
