import { api, enter, expect, tab, test } from './fixtures'

const top = /^Say hi to/

test('Walt drives, the bus breaks down, and they walk onto the map', async ({ page }) => {
  await enter(page, '/discover', { onboard: true })
  await page.getByRole('button', { name: 'Get on the bus' }).click()
  const ride = page.getByRole('dialog', { name: 'The ride in' })
  await expect(ride).toContainText('I drove this bus for thirty years')
  await ride.getByRole('button', { name: 'Turn Walt’s voice off' }).click()
  await expect(ride.getByRole('button', { name: 'Turn Walt’s voice on' })).toBeVisible()
  await ride.getByRole('button', { name: 'Look out of the window' }).click()
  const stuck = page.getByRole('dialog', { name: 'Bang.' })
  await expect(stuck).toContainText('That was the engine')
  const saved = page.waitForResponse('**/api/taste')
  await stuck.getByRole('button', { name: 'Walk into town' }).click()
  await saved
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('Your bus', { exact: true })).toBeInViewport()
  await expect(page.getByRole('status').filter({ hasText: 'Here we are' })).toBeVisible()
})

test('the bus breaks down by itself when Walt has had his say', async ({ page }) => {
  await enter(page, '/', { onboard: true })
  await page.getByRole('button', { name: 'Get on the bus' }).click()
  await expect(page.getByRole('dialog', { name: 'The ride in' })).toBeVisible()
  await page.locator('audio').dispatchEvent('ended')
  await expect(page.getByRole('dialog', { name: 'Bang.' })).toBeVisible()
})

test('changing it in your Profile follows the account', async ({ page }) => {
  await enter(page)
  await tab(page, 'Profile').click()
  const saved = page.waitForResponse('**/api/taste')
  await page.getByRole('group', { name: 'You want to hang out with' }).getByRole('button', { name: 'Men', exact: true }).click()
  await saved
  // A browser that knows the account but not the answers does not ask again.
  await page.evaluate(() => localStorage.removeItem('sw.taste'))
  await page.goto('/discover')
  const { body } = await api(page, '/api/me')
  expect(body.taste.meets).toEqual(['MAN'])
  await expect(page.getByRole('button', { name: top })).toHaveAccessibleName(/Walt|Jonah|Omar|Dev|Leo|Kai|Wren/)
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
