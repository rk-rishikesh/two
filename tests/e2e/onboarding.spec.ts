import { api, enter, expect, tab, test } from './fixtures'

const top = /^Say hi to/

test('the story asks where, who with and what about, and ends with someone to talk to', async ({ page }) => {
  await enter(page, '/', { onboard: true })
  await page.getByRole('button', { name: 'Step into town' }).click()
  await expect(page.getByRole('heading', { name: 'Where do you want to spend tonight?' })).toBeVisible()
  await page.getByRole('button', { name: /^The corner shop/ }).click()
  await page.getByRole('button', { name: 'Head that way' }).click()
  await expect(page.getByRole('heading', { name: 'Who do you want to hang out with?' })).toBeVisible()
  await page.getByRole('button', { name: 'Men', exact: true }).click()
  await page.getByRole('button', { name: 'Keep walking' }).click()
  await expect(page.getByRole('dialog')).toContainText('Walt’s on the bench')
  await expect(page.getByRole('button', { name: 'Romance' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Tarot' }).click()
  await page.getByRole('button', { name: 'Walk into town' }).click()
  // Several men are good for a laugh. Omar also reads tarot.
  await expect(page.getByRole('heading', { name: 'That’s Omar.' })).toBeVisible()
  const saved = page.waitForResponse('**/api/taste')
  await page.getByRole('button', { name: 'Say hi to Omar' }).click()
  await saved
  expect((await api(page, '/api/me')).body.taste).toEqual({ intents: ['laugh'], gender: null, meets: ['MAN'], vibes: ['tarot'] })
  await page.getByRole('dialog', { name: /^You’ve met/ }).getByRole('button').first().click()
  await expect(page).toHaveURL('/inbox/omar')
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
  const arrival = page.getByRole('dialog', { name: 'You just got off the last bus.' })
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
