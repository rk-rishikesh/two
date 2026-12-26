import type { PublicSpirit } from '@/lib/types'

/** Why someone is in town. Empty for those who always were. */
export const ORIGINS: Record<PublicSpirit['origin'], string> = { TOWN: '', MADE: 'Made by you', TWIN: 'Your twin', ARRIVAL: 'New in town', NIGHT: 'After Dark' }
