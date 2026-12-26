import { expect, test as base, type Page } from '@playwright/test'

export { expect }

const byte = () => Math.floor(Math.random() * 256)

export const test = base.extend<{
  /** Regular expressions for console errors a test causes on purpose. */
  expectedErrors: RegExp[]
  quietConsole: void
}>({
  // Everyone gets their own address, so parallel tests do not share a rate limit.
  extraHTTPHeaders: async ({}, provide) => provide({ 'x-forwarded-for': `10.${byte()}.${byte()}.${byte()}` }),
  expectedErrors: async ({}, provide) => provide([]),
  quietConsole: [
    async ({ page, expectedErrors }, provide) => {
      const problems: string[] = []
      page.on('console', (message) => {
        if (['error', 'warning'].includes(message.type())) problems.push(`${message.text()} ${message.location().url}`)
      })
      page.on('pageerror', (error) => problems.push(String(error)))
      await provide()
      expect(problems.filter((problem) => !expectedErrors.some((expected) => expected.test(problem)))).toEqual([])
    },
    { auto: true },
  ],
})

/** Through the age gate, and past onboarding unless a test wants to see it. */
export async function enter(page: Page, path = '/discover', { onboard = false } = {}) {
  await page.goto(path)
  const session = page.waitForResponse('**/api/session')
  await page.getByRole('button', { name: 'I’m 18+. Enter Spirits.world' }).click()
  await session
  if (onboard) return
  const saved = page.waitForResponse('**/api/taste')
  await page.getByRole('button', { name: 'Skip' }).click()
  await saved
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

export const api = (page: Page, path: string, body?: unknown) =>
  page.evaluate(
    async ([path, body]) => {
      const response = await fetch(path as string, body === undefined ? undefined : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      return { status: response.status, body: await response.json().catch(() => null) }
    },
    [path, body],
  )

/** Skips the part another test covers. */
export async function enterBonded(page: Page, path: string, slugs = ['walt']) {
  await enter(page)
  for (const slug of slugs) expect((await api(page, '/api/matches', { slug })).status).toBe(201)
  await page.goto(path)
}

export async function drag(page: Page, dx: number, dy = 0, from = { x: 195, y: 330 }, steps = 8) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  for (let step = 1; step <= steps; step++) await page.mouse.move(from.x + (dx * step) / steps, from.y + (dy * step) / steps)
  await page.mouse.up()
}

export async function say(page: Page, name: string, text: string) {
  await page.getByLabel(`Message ${name}`).fill(text)
  await page.getByRole('button', { name: 'Send' }).click()
}

/** Waits until a reply is stored and has finished typing itself out. */
export async function replied(page: Page) {
  await expect(page.getByTestId('streaming')).toBeVisible()
  await expect(page.getByTestId('streaming')).toHaveCount(0)
}

export const credits = (page: Page) => page.getByTestId('credits')
export const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name })
