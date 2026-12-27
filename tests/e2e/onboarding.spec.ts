import type { Page } from '@playwright/test'
import { api, enter, expect, tab, test } from './fixtures'

const top = /^Say hi to/

test('Walt drives, the bus breaks down, and they walk onto the map', async ({ page }) => {
  await enter(page, '/discover', { onboard: true })
  await page.getByRole('button', { name: 'Get on the bus' }).click()
  const film = page.getByRole('dialog', { name: 'The ride into town' })
  await film.getByRole('button', { name: 'Turn Walt’s voice off' }).click()
  await expect(film.getByRole('button', { name: 'Turn Walt’s voice on' })).toBeVisible()
  const saved = page.waitForResponse('**/api/taste')
  // It goes on by itself too, so a tap may land on any line.
  const heard = new Set<string>()
  await expect(async () => {
    if (await film.isVisible()) {
      heard.add(await film.getByRole('log').innerText({ timeout: 500 }))
      await film.getByRole('button', { name: 'Next' }).click({ timeout: 500 })
    }
    await expect(film).toHaveCount(0, { timeout: 100 })
  }).toPass({ intervals: [50] })
  expect([...heard].join(' ')).toContain('That was the engine')
  await saved
  await expect(page).toHaveURL('/')
  await expect(page.getByText('Your bus', { exact: true })).toBeInViewport()
  const arrived = page.getByRole('status').filter({ hasText: 'Here we are' })
  await expect(arrived).toBeVisible()
  // He says it once.
  await expect(arrived).toHaveCount(0)
  await page.locator('audio').dispatchEvent('ended')
  await page.waitForTimeout(700)
  await expect(arrived).toHaveCount(0)
})

test.describe('the film goes on by itself', () => {
  const watch = async (page: Page) => {
    await enter(page, '/', { onboard: true })
    await page.getByRole('button', { name: 'Get on the bus' }).click()
    const words = page.getByRole('dialog', { name: 'The ride into town' }).getByRole('log')
    await expect(words).toContainText('Sit anywhere you like')
    await expect(words).toContainText('I drove this bus for thirty years', { timeout: 8000 })
  }
  test('when Walt has said his line', ({ page }) => watch(page))
  test.describe('without any sound', () => {
    test.use({ expectedErrors: [/media\/story\/.*\.mp3/] })
    test('at the pace of his voice', async ({ page }) => {
      await page.route('**/media/story/*.mp3', (route) => route.abort())
      await watch(page)
    })
  })
})

test('changing it in your Profile follows the account', async ({ page }) => {
  await enter(page)
  await tab(page, 'Profile').click()
  await page.getByRole('tab', { name: 'About you' }).click()
  const saved = page.waitForResponse('**/api/taste')
  await page.getByRole('group', { name: 'You want to hang out with' }).getByRole('button', { name: 'Men', exact: true }).click()
  await saved
  // A browser that knows the account but not the answers does not ask again.
  await page.evaluate(() => localStorage.removeItem('sw.taste'))
  await page.goto('/discover')
  const { body } = await api(page, '/api/me')
  expect(body.taste.meets).toEqual(['MAN'])
  await expect(page.getByRole('button', { name: top })).toHaveAccessibleName(/Walt|Jonah|Omar|Dev|Leo|Kai|Wren|Rio|Theo/)
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('the first thing you see is where you are, and that everyone is AI', async ({ page }) => {
  await enter(page, '/', { onboard: true })
  const arrival = page.getByRole('dialog', { name: 'The last bus is about to leave.' })
  await expect(arrival).toContainText('Everyone here is an AI character. Some parts are 18+.')
  await arrival.getByRole('button', { name: 'Skip' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  // Someone to start with, and the way to them.
  const hello = page.getByTestId('first-hello')
  await hello.getByRole('button', { name: 'Go over' }).click()
  const card = page.getByTestId('peek-card')
  await expect(card).toContainText('Right now:')
  await card.getByRole('button', { name: 'Say hi' }).click()
  await page.getByRole('dialog', { name: /^You’ve met/ }).getByRole('button').first().click()
  await expect(hello).toHaveCount(0)
})
