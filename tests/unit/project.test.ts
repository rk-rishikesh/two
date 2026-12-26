import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { decodeBase58 } from '@/lib/auth-encoding'
import { CREDIT_PACKS, usdcValue } from '@/lib/pricing'
import { seedSpirits } from '@/prisma/spirits'

const root = path.resolve(import.meta.dirname, '../..')

describe('dependencies', () => {
  const banned = /stripe|paypal|braintree|openai|@ai-sdk|langchain/i
  it('has no Stripe, PayPal or OpenAI package, even indirectly', () => {
    const lock = readFileSync(path.join(root, 'pnpm-lock.yaml'), 'utf8')
    const packages = lock.slice(lock.indexOf('\npackages:'), lock.indexOf('\nsnapshots:')).match(/^ {2}\S.*(?=:$)/gm) ?? []
    expect(packages.length).toBeGreaterThan(100)
    expect(packages.filter((name) => banned.test(name))).toEqual([])
  })
  it('never calls them either', () => {
    let hits = ''
    try {
      hits = execFileSync('grep', ['-rlE', 'api\\.openai\\.com|api\\.stripe\\.com|js\\.stripe\\.com|paypal\\.com', 'app', 'lib', 'components', '--exclude-dir=generated'], { cwd: root, encoding: 'utf8' })
    } catch {
      // grep exits 1 when it finds nothing.
    }
    expect(hits).toBe('')
  })
})

describe('the seed cast', () => {
  it('lives all over town', () => {
    const districts = Object.groupBy(seedSpirits, (spirit) => spirit.district)
    expect(Object.fromEntries(Object.entries(districts).map(([id, list]) => [id, list!.length]))).toEqual({ CORNER: 10, OBSERVATORY: 6 })
  })
  it('is all adults, in the age, the persona and what the image model is told', () => {
    for (const { slug, age, systemPrompt, look } of seedSpirits) {
      expect(age, slug).toBeGreaterThanOrEqual(18)
      expect(systemPrompt, slug).toContain(`${age}`)
      expect(look, slug).toMatch(/in (?:her|his|their) (?:early|mid|late) (?:twenties|thirties|forties)/)
      expect(look, slug).toMatch(/closed collar|high-necked|buttoned to the collar|zipped-up|zipped up to the neck|buttoned-up|bow tie|zipped-up|roll-neck|popped collar over a dark shirt/)
    }
  })
  it('fits its captions and voice lines to the screen', () => {
    for (const spirit of seedSpirits) {
      for (const caption of [spirit.caption, spirit.storyCaption]) expect(caption.length, caption).toBeLessThanOrEqual(64)
      expect(spirit.voiceLine.split(' ').length, spirit.slug).toBeLessThanOrEqual(12)
    }
  })
})

describe('pricing', () => {
  it('never charges more per credit for a bigger pack', () => {
    const rates = CREDIT_PACKS.map((pack) => pack.usdc / pack.credits)
    expect([...rates].sort((a, b) => b - a)).toEqual(rates)
  })
  it('values a balance in USDC', () => expect(usdcValue(25)).toBe('2.50'))
})

describe('decodeBase58', () => {
  it('reads a Solana address', () => expect(decodeBase58('So11111111111111111111111111111111111111112')).toHaveLength(32))
  it('keeps leading zeros', () => expect([...decodeBase58('11z')!]).toEqual([0, 0, 57]))
  it('refuses letters that are not in the alphabet', () => expect(decodeBase58('0OIl')).toBeNull())
})
