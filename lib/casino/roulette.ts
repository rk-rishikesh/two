/** A wheel with one zero. Outside bets pay 1 to 1, dozens 2 to 1, a single number 35 to 1. */
export const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26] as const
const RED = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36])
export const colorOf = (number: number) => (number === 0 ? 'green' : RED.has(number) ? 'red' : 'black')

const OUTSIDE = {
  red: { label: 'Red', pays: 1, wins: (n: number) => colorOf(n) === 'red' },
  black: { label: 'Black', pays: 1, wins: (n: number) => colorOf(n) === 'black' },
  even: { label: 'Even', pays: 1, wins: (n: number) => n > 0 && n % 2 === 0 },
  odd: { label: 'Odd', pays: 1, wins: (n: number) => n % 2 === 1 },
  low: { label: '1 to 18', pays: 1, wins: (n: number) => n >= 1 && n <= 18 },
  high: { label: '19 to 36', pays: 1, wins: (n: number) => n >= 19 },
  first: { label: '1st 12', pays: 2, wins: (n: number) => n >= 1 && n <= 12 },
  second: { label: '2nd 12', pays: 2, wins: (n: number) => n >= 13 && n <= 24 },
  third: { label: '3rd 12', pays: 2, wins: (n: number) => n >= 25 },
} as const
export type OutsideId = keyof typeof OUTSIDE
export const OUTSIDE_IDS = Object.keys(OUTSIDE) as OutsideId[]
export const outsideOf = (id: OutsideId) => OUTSIDE[id]

/** A number is a bet on that number. */
export type Spot = OutsideId | number
export type Bets = ReadonlyMap<Spot, number>

export const spin = (random: () => number) => WHEEL[Math.floor(random() * WHEEL.length)]
export const wins = (spot: Spot, landed: number) => (typeof spot === 'number' ? spot === landed : OUTSIDE[spot].wins(landed))
export const totalOf = (bets: Bets) => [...bets.values()].reduce((sum, chips) => sum + chips, 0)
/** What comes back, the winning bets themselves included. */
export const paysOut = (bets: Bets, landed: number) =>
  [...bets].reduce((sum, [spot, chips]) => sum + (wins(spot, landed) ? chips * ((typeof spot === 'number' ? 35 : OUTSIDE[spot].pays) + 1) : 0), 0)
