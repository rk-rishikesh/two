/** Shared by server and browser. The server never trusts a price sent to it. */

export const WELCOME_CREDITS = 25
export const SNAP_REQUEST_CREDITS = 5
/** Under `pnpm dev` nothing costs credits, and this is the balance shown. A build always charges. */
export const CREDITS_FREE = process.env.NODE_ENV === 'development'
const PLENTY = 9999
export const balanceOf = (credits: number) => (CREDITS_FREE ? PLENTY : credits)
/** Per day, across every chat. More under `pnpm dev`, for trying things out. A build always has 100. */
export const FREE_MESSAGES = process.env.NODE_ENV === 'development' ? 1000 : 100
/** What keeps a chat going after that. */
export const MESSAGE_PACK = { credits: 1, messages: 20 } as const

export const CREDIT_PACKS = [
  { id: 'taste', credits: 50, usdc: 5 },
  { id: 'night', credits: 120, usdc: 10 },
  { id: 'regular', credits: 300, usdc: 20 },
] as const
export type PackId = (typeof CREDIT_PACKS)[number]['id']

/** Value of a balance at the smallest pack's rate. */
export const usdcValue = (credits: number) => ((credits * CREDIT_PACKS[0].usdc) / CREDIT_PACKS[0].credits).toFixed(2)

/** What a requested snap can be. Nothing a user types reaches an image model: it only picks one of these. */
export const SNAP_VIBES = [
  { id: 'right-now', label: 'Where you are right now' },
  { id: 'late', label: 'Late-night look' },
  { id: 'smile', label: 'Something that made you smile' },
  { id: 'work', label: 'What you’re working on' },
  { id: 'outside', label: 'Out in the open' },
  { id: 'full', label: 'Head to toe' },
  { id: 'food', label: 'What you’re eating' },
  { id: 'view', label: 'Your view' },
] as const
export type SnapVibe = (typeof SNAP_VIBES)[number]['id']
