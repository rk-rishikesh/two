import 'server-only'
import { env } from '@/lib/env'
import { ApiError } from '@/lib/http'
import type { CREDIT_PACKS } from '@/lib/pricing'

/**
 * The seam where USDC goes in. A real provider answers `payment_required` with where to send the
 * USDC (an x402 402 response carries exactly this), verifies the transfer, then answers `paid`.
 * The ledger only ever sees `paid`.
 */
export type Order = {
  userId: string
  pack: (typeof CREDIT_PACKS)[number]
  chain: 'BASE' | 'SOLANA'
  /** Unique per purchase attempt. The same key can never add credits twice. */
  key: string
}
export type Checkout =
  | { status: 'paid'; reference: string }
  | { status: 'payment_required'; chain: Order['chain']; payTo: string; amountUsdc: number; reference: string }

export interface PaymentProvider {
  checkout(order: Order): Promise<Checkout>
}

/** Adds credits without moving money. Never on by default in production. */
const stub: PaymentProvider = {
  checkout: async ({ key }) => ({ status: 'paid', reference: `stub:${key}` }),
}

export function paymentProvider(): PaymentProvider {
  if (env.paymentsMode === 'stub') return stub
  throw new ApiError(503, 'payments_off', 'Buying credits isn’t open yet.')
}
