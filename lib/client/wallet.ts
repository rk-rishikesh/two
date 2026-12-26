'use client'

import { post } from '@/lib/client/api'
import type { MeDto } from '@/lib/types'

/** Signs a plain-text message to prove an address. Nothing here can move money. */

type Eip1193 = { request: (call: { method: string; params?: unknown[] }) => Promise<unknown> }
type SolanaWallet = {
  connect: () => Promise<{ publicKey: { toString: () => string } }>
  signMessage: (message: Uint8Array, display: 'utf8') => Promise<{ signature: Uint8Array }>
}
type WalletWindow = Window & { ethereum?: Eip1193; solana?: SolanaWallet; phantom?: { solana?: SolanaWallet } }

export type Linked = { me: MeDto; switched: boolean }
type Challenge = { challengeId: string; message: string }

export class NoWallet extends Error {}

const toHex = (text: string) => `0x${Array.from(new TextEncoder().encode(text), (byte) => byte.toString(16).padStart(2, '0')).join('')}`

async function prove(chain: 'BASE' | 'SOLANA', address: string, sign: (message: string) => Promise<string>): Promise<Linked> {
  const { challengeId, message } = await post<Challenge>('/api/auth/wallet', { step: 'challenge', chain, address })
  const signature = await sign(message)
  return post<Linked>('/api/auth/wallet', { step: 'verify', challengeId, message, signature })
}

export async function linkBase(): Promise<Linked> {
  const wallet = (window as WalletWindow).ethereum
  if (!wallet) throw new NoWallet()
  const [address] = (await wallet.request({ method: 'eth_requestAccounts' })) as string[]
  return prove('BASE', address, async (message) => (await wallet.request({ method: 'personal_sign', params: [toHex(message), address] })) as string)
}

export async function linkSolana(): Promise<Linked> {
  const wallet = (window as WalletWindow).phantom?.solana ?? (window as WalletWindow).solana
  if (!wallet) throw new NoWallet()
  const { publicKey } = await wallet.connect()
  return prove('SOLANA', publicKey.toString(), async (message) => {
    const { signature } = await wallet.signMessage(new TextEncoder().encode(message), 'utf8')
    return btoa(String.fromCharCode(...signature))
  })
}

/** Both kinds of wallet use 4001 for "the person said no". */
export const wasDeclined = (error: unknown) => typeof error === 'object' && error !== null && 'code' in error && error.code === 4001
