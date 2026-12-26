import 'server-only'
import { createHash, createPublicKey, randomBytes, randomInt, timingSafeEqual, verify } from 'node:crypto'
import { getAddress, isAddress, verifyMessage } from 'viem'
import { decodeBase58 } from '@/lib/auth-encoding'
import { db, isUniqueViolation } from '@/lib/db'
import { isProduction } from '@/lib/env'
import type { User } from '@/lib/generated/prisma/client'
import type { WalletChain } from '@/lib/generated/prisma/enums'
import { ApiError } from '@/lib/http'

/**
 * Upgrading a guest. Proving an address that already has an account signs in to that account
 * instead; the guest stays behind, so welcome credits cannot be farmed by merging.
 */

const TTL_MS = 10 * 60_000
const MAX_ATTEMPTS = 5

const hash = (value: string) => createHash('sha256').update(value).digest('hex')
const sameHash = (a: string, b: string) => timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'))

function cleanAddress(chain: WalletChain, address: string): string {
  if (chain === 'BASE' && isAddress(address)) return getAddress(address)
  if (chain === 'SOLANA' && decodeBase58(address)?.length === 32) return address
  throw new ApiError(400, 'bad_address', 'That doesn’t look like a wallet address.')
}

function verifySolana(address: string, message: string, signature: string): boolean {
  const publicKey = decodeBase58(address)
  const bytes = Buffer.from(signature, 'base64')
  if (publicKey?.length !== 32 || bytes.length !== 64) return false
  const key = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: Buffer.from(publicKey).toString('base64url') }, format: 'jwk' })
  return verify(null, Buffer.from(message), key, bytes)
}

export async function walletChallenge(user: User, chain: WalletChain, rawAddress: string, host: string) {
  const address = cleanAddress(chain, rawAddress)
  const now = new Date()
  // EIP-4361 for Base. Solana wallets show the same text.
  const message = [
    `${host} wants you to sign in with your ${chain === 'BASE' ? 'Ethereum' : 'Solana'} account:`,
    address,
    '',
    'Link this wallet to Spirits.world. This is free and moves no funds.',
    '',
    `URI: https://${host}`,
    'Version: 1',
    ...(chain === 'BASE' ? ['Chain ID: 8453'] : []),
    `Nonce: ${randomBytes(12).toString('hex')}`,
    `Issued At: ${now.toISOString()}`,
    `Expiration Time: ${new Date(now.getTime() + TTL_MS).toISOString()}`,
  ].join('\n')
  const challenge = await db.authChallenge.create({
    data: { userId: user.id, kind: 'wallet', subject: `${chain}:${address}`, secretHash: hash(message), expiresAt: new Date(now.getTime() + TTL_MS) },
  })
  return { challengeId: challenge.id, message }
}

/** Counts the attempt first, so guesses in parallel cannot get more than their share. */
async function takeAttempt(user: User, kind: 'wallet' | 'email', challengeId: string) {
  const { count } = await db.authChallenge.updateMany({
    where: { id: challengeId, userId: user.id, kind, consumedAt: null, attempts: { lt: MAX_ATTEMPTS }, expiresAt: { gt: new Date() } },
    data: { attempts: { increment: 1 } },
  })
  if (count === 0) throw new ApiError(410, 'challenge_expired', 'That request expired. Start again.')
  return db.authChallenge.findUniqueOrThrow({ where: { id: challengeId } })
}

async function consume(challengeId: string) {
  const { count } = await db.authChallenge.updateMany({ where: { id: challengeId, consumedAt: null }, data: { consumedAt: new Date() } })
  if (count === 0) throw new ApiError(410, 'challenge_expired', 'That request was already used.')
}

/** Links the proven identity to the guest, or returns the account that already owns it. */
async function claim(user: User, where: { email: string } | { walletChain_walletAddress: { walletChain: WalletChain; walletAddress: string } }, data: Partial<User>) {
  const owner = await db.user.findUnique({ where: where as { id: string } & typeof where })
  if (owner) return { user: owner, switched: owner.id !== user.id }
  try {
    return { user: await db.user.update({ where: { id: user.id }, data }), switched: false }
  } catch (error) {
    if (isUniqueViolation(error)) throw new ApiError(409, 'already_linked', 'That was just linked somewhere else. Try again.')
    throw error
  }
}

export async function verifyWallet(user: User, input: { challengeId: string; message: string; signature: string }) {
  const challenge = await takeAttempt(user, 'wallet', input.challengeId)
  const [chain, address] = challenge.subject.split(':') as [WalletChain, string]
  const genuine =
    sameHash(hash(input.message), challenge.secretHash) &&
    (chain === 'BASE'
      ? await verifyMessage({ address: address as `0x${string}`, message: input.message, signature: input.signature as `0x${string}` }).catch(() => false)
      : verifySolana(address, input.message, input.signature))
  if (!genuine) throw new ApiError(401, 'bad_signature', 'That signature doesn’t match the wallet.')
  await consume(challenge.id)
  return claim(
    user,
    { walletChain_walletAddress: { walletChain: chain, walletAddress: address } },
    { walletChain: chain, walletAddress: address, ...(user.kind === 'GUEST' ? { kind: 'WALLET' as const } : {}) },
  )
}

/** Wire a mail provider in here. Until then production says so instead of pretending. */
async function sendCode(email: string, code: string) {
  if (isProduction) throw new ApiError(503, 'email_off', 'Email sign-in isn’t open yet.')
  console.info(`\n  Sign-in code for ${email}: ${code}\n`)
}

export async function emailChallenge(user: User, rawEmail: string) {
  const email = rawEmail.trim().toLowerCase()
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  await sendCode(email, code)
  const challenge = await db.authChallenge.create({
    data: { userId: user.id, kind: 'email', subject: email, secretHash: hash(`${email}:${code}`), expiresAt: new Date(Date.now() + TTL_MS) },
  })
  // The interface says where to look, rather than claim an email went out.
  return { challengeId: challenge.id, sentTo: 'console' as const }
}

export async function verifyEmail(user: User, input: { challengeId: string; code: string }) {
  const challenge = await takeAttempt(user, 'email', input.challengeId)
  if (!sameHash(hash(`${challenge.subject}:${input.code}`), challenge.secretHash)) throw new ApiError(401, 'bad_code', 'That code isn’t right.')
  await consume(challenge.id)
  return claim(user, { email: challenge.subject }, { email: challenge.subject, ...(user.kind === 'GUEST' ? { kind: 'EMAIL' as const } : {}) })
}
