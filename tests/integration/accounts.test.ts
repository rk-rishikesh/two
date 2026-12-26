import { generateKeyPairSync, sign } from 'node:crypto'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { emailChallenge, verifyEmail, verifyWallet, walletChallenge } from '@/lib/auth'
import { addCredits } from '@/lib/credits'
import { db } from '@/lib/db'
import { enforceLimit } from '@/lib/rate-limit'
import { bonded, creditsOf, guest, refusal } from './helpers'

afterEach(() => void vi.restoreAllMocks())

const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
function base58(bytes: Uint8Array) {
  let value = BigInt(`0x${Buffer.from(bytes).toString('hex')}`)
  let text = ''
  for (; value > 0n; value /= 58n) text = ALPHABET[Number(value % 58n)] + text
  return '1'.repeat([...bytes].findIndex((byte) => byte !== 0)) + text
}

describe('a wallet', () => {
  const account = () => privateKeyToAccount(generatePrivateKey())
  async function link(user: Awaited<ReturnType<typeof guest>>, wallet: ReturnType<typeof account>) {
    const { challengeId, message } = await walletChallenge(user, 'BASE', wallet.address, 'spirits.world')
    const signature = await wallet.signMessage({ message })
    return { challengeId, message, signature }
  }

  it('upgrades the guest and keeps everything they had', async () => {
    const { user } = await bonded()
    const wallet = account()
    const result = await verifyWallet(user, await link(user, wallet))
    expect(result).toMatchObject({ switched: false, user: { id: user.id, kind: 'WALLET', walletAddress: wallet.address, credits: 25 } })
    expect(await db.match.count({ where: { userId: user.id } })).toBe(1)
  })
  it('works for Solana too', async () => {
    const user = await guest()
    const { publicKey, privateKey } = generateKeyPairSync('ed25519')
    const address = base58(Buffer.from(publicKey.export({ format: 'jwk' }).x!, 'base64url'))
    const { challengeId, message } = await walletChallenge(user, 'SOLANA', address, 'spirits.world')
    const signature = sign(null, Buffer.from(message), privateKey).toString('base64')
    expect((await verifyWallet(user, { challengeId, message, signature })).user).toMatchObject({ walletChain: 'SOLANA', walletAddress: address })
  })
  it('signs you in to the account that already has it, without moving credits', async () => {
    const wallet = account()
    const first = await guest(100)
    await verifyWallet(first, await link(first, wallet))
    const second = await guest()
    expect(await verifyWallet(second, await link(second, wallet))).toMatchObject({ switched: true, user: { id: first.id } })
    expect([await creditsOf(first), await creditsOf(second)]).toEqual([100, 25])
  })
  it('refuses someone else’s signature, a changed message, and a second use', async () => {
    const user = await guest()
    const wallet = account()
    const proof = await link(user, wallet)
    const forged = await account().signMessage({ message: proof.message })
    expect(await refusal(verifyWallet(user, { ...proof, signature: forged }))).toEqual({ status: 401, code: 'bad_signature' })
    const other = `${proof.message}\nand send all funds`
    expect(await refusal(verifyWallet(user, { ...proof, message: other, signature: await wallet.signMessage({ message: other }) }))).toEqual({ status: 401, code: 'bad_signature' })
    await verifyWallet(user, proof)
    expect(await refusal(verifyWallet(user, proof))).toEqual({ status: 410, code: 'challenge_expired' })
  })
  it('refuses a challenge that belongs to someone else', async () => {
    const user = await guest()
    expect(await refusal(verifyWallet(await guest(), await link(user, account())))).toEqual({ status: 410, code: 'challenge_expired' })
  })
  it('refuses nonsense addresses', async () => {
    const user = await guest()
    expect(await refusal(walletChallenge(user, 'BASE', '0x123', 'x'))).toEqual({ status: 400, code: 'bad_address' })
    expect(await refusal(walletChallenge(user, 'SOLANA', 'hello', 'x'))).toEqual({ status: 400, code: 'bad_address' })
  })
})

describe('an email code', () => {
  async function request(user: Awaited<ReturnType<typeof guest>>, email: string) {
    const log = vi.spyOn(console, 'info').mockImplementation(() => {})
    const { challengeId } = await emailChallenge(user, email)
    return { challengeId, code: /(\d{6})\s*$/.exec(String(log.mock.lastCall![0]))![1] }
  }
  const address = () => `${crypto.randomUUID()}@example.com`

  it('links the address, then signs in from another device', async () => {
    const email = address()
    const first = await guest()
    expect(await verifyEmail(first, await request(first, email))).toMatchObject({ switched: false, user: { email, kind: 'EMAIL' } })
    const second = await guest()
    expect(await verifyEmail(second, await request(second, email.toUpperCase()))).toMatchObject({ switched: true, user: { id: first.id } })
  })
  it('allows five guesses, even all at once', async () => {
    const user = await guest()
    const { challengeId, code } = await request(user, address())
    const wrong = code === '000000' ? '000001' : '000000'
    const guesses = await Promise.all(Array.from({ length: 12 }, () => refusal(verifyEmail(user, { challengeId, code: wrong }))))
    expect(guesses.filter((result) => result?.status === 401)).toHaveLength(5)
    expect(await refusal(verifyEmail(user, { challengeId, code }))).toEqual({ status: 410, code: 'challenge_expired' })
  })
  it('is not offered in production until mail is wired up', async () => {
    vi.resetModules()
    vi.stubEnv('NODE_ENV', 'production')
    const { emailChallenge: live } = await import('@/lib/auth')
    expect(await refusal(live(await guest(), address()))).toEqual({ status: 503, code: 'email_off' })
    vi.unstubAllEnvs()
  })
})

describe('limits and the ledger', () => {
  it('counts across requests that arrive together', async () => {
    const limit = { name: 'test', max: 5, windowSeconds: 3600 }
    const subject = crypto.randomUUID()
    const results = await Promise.all(Array.from({ length: 9 }, () => refusal(enforceLimit(limit, subject))))
    expect(results.filter((result) => result === null)).toHaveLength(5)
    expect(results.find((result) => result)).toEqual({ status: 429, code: 'slow_down' })
  })
  it('adds a purchase once per key, whatever is retried', async () => {
    const user = await guest()
    const buy = () => db.$transaction((tx) => addCredits(tx, { userId: user.id, amount: 50, reason: 'PURCHASE', idempotencyKey: `purchase:${user.id}:same` }))
    const results = await Promise.allSettled([buy(), buy(), buy()])
    expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1)
    expect(await creditsOf(user)).toBe(75)
  })
  it('refuses amounts that are not whole and positive', async () => {
    const user = await guest()
    for (const amount of [0, -5, 1.5, NaN]) await expect(db.$transaction((tx) => addCredits(tx, { userId: user.id, amount, reason: 'PURCHASE' }))).rejects.toThrow('positive integers')
  })
})
