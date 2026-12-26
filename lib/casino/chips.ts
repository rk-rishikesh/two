/** Play chips. They cannot be bought, sold, won for anything or taken out: there is no way from here to credits or money. */
export const DAILY_CHIPS = 500
/** What the house puts in front of somebody who has run out. */
export const ON_THE_HOUSE = 200
export const CHIP_SIZES = [5, 25, 100] as const

export type Purse = { day: string; chips: number }

/** Everybody starts the day with at least the day's chips, and keeps what they won. */
export const purseFor = (purse: Purse | null, day: string): Purse => (!purse ? { day, chips: DAILY_CHIPS } : purse.day === day ? purse : { day, chips: Math.max(purse.chips, DAILY_CHIPS) })

export function toPurse(value: unknown): Purse | null {
  const { day, chips } = (value ?? {}) as Partial<Purse>
  return typeof day === 'string' && typeof chips === 'number' && Number.isSafeInteger(chips) && chips >= 0 ? { day, chips } : null
}
export const isBroke = (chips: number) => chips < CHIP_SIZES[0]

/** From 0 to 1, from the browser's own source of chance. */
export const chance = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32
