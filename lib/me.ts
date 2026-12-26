import 'server-only'
import { allowanceOf } from '@/lib/allowance'
import { env } from '@/lib/env'
import type { User } from '@/lib/generated/prisma/client'
import { aiMode } from '@/lib/llm'
import { balanceOf } from '@/lib/pricing'
import { lockMessage } from '@/lib/session'
import { toTaste } from '@/lib/taste'
import type { MeDto } from '@/lib/types'

export const toMe = (user: User): MeDto => ({
  kind: user.kind === 'WALLET' ? 'wallet' : user.kind === 'EMAIL' ? 'email' : 'guest',
  email: user.email,
  wallet: user.walletAddress && user.walletChain ? { chain: user.walletChain, address: user.walletAddress } : null,
  credits: balanceOf(user.credits),
  allowance: allowanceOf(user),
  locked: user.lockedAt ? lockMessage(user) : null,
  taste: user.tasteAt ? toTaste(user) : null,
  textsFirst: user.textsFirst,
  ai: aiMode(),
  payments: env.paymentsMode,
})
