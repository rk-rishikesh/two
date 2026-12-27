import { expect, test } from '@playwright/test'
import { api, enter } from './fixtures'

const tap = async (page: import('@playwright/test').Page, group: string, ...names: string[]) => {
  for (const name of names) await page.getByRole('group', { name: group, exact: true }).getByRole('button', { name, exact: true }).click()
}

test('taps make a person, who can be met, found and sent away', async ({ page }) => {
  await enter(page, '/')
  await page.getByRole('button', { name: 'Imagine someone' }).click()
  const maker = page.getByRole('dialog', { name: 'Imagine someone' })
  await expect(maker).toContainText('Real people can’t be added.')
  await maker.getByRole('button', { name: /A new character/ }).click()
  await expect(maker.locator('input, textarea')).toHaveCount(0)

  const next = maker.getByRole('button', { name: 'Next' })
  await expect(next).toBeDisabled()
  await tap(page, 'Age', '23–29')
  await tap(page, 'They are', 'Woman')
  await next.click()

  await tap(page, 'Background', 'Black')
  await tap(page, 'Hair', 'Box braids')
  await tap(page, 'Style', 'Streetwear')
  await expect(next).toBeDisabled()
  await tap(page, 'Hair colour', 'Black')
  await next.click()

  await tap(page, 'Works as', 'Skater')
  // Three at most: the first one is let go.
  await tap(page, 'Nature', 'Funny', 'Gentle', 'Blunt', 'Curious')
  await expect(maker.getByRole('button', { name: 'Funny', exact: true })).toHaveAttribute('aria-pressed', 'false')
  await tap(page, 'Texts like', 'Short and dry')
  await next.click()

  await tap(page, 'To me they’re', 'An easy friend')
  await tap(page, 'Into', 'Music', 'Art')
  await next.click()

  const pick = maker.getByRole('group', { name: 'Name' }).getByRole('button').first()
  const name = (await pick.textContent())!
  await pick.click()
  await maker.getByRole('button', { name: 'Bring them here' }).click()
  await expect(maker.getByRole('heading', { name: new RegExp(`^${name} \\d\\d$`) })).toBeVisible({ timeout: 15_000 })
  await expect(maker.getByText('Only yours')).toBeVisible()

  const met = page.waitForResponse('**/api/matches')
  await maker.getByRole('button', { name: 'Say hi' }).click()
  await met
  await page.getByRole('dialog', { name: `You’ve met ${name}` }).getByRole('button', { name: 'Open chat' }).click()
  await expect(page.getByRole('log')).toContainText('do you like')
  // Also after coming straight here, before the browser knows who that is.
  await page.reload()
  await expect(page.getByRole('log')).toContainText('do you like')

  await page.goto('/')
  await page.getByRole('button', { name: `Find ${name}` }).click()
  await expect(page.getByTestId('peek-card')).toContainText('Made by you')

  await page.goto('/vault')
  await page.getByRole('tab', { name: 'Made by you' }).click()
  await page.getByRole('button', { name: `Say goodbye to ${name}` }).click()
  await page.getByRole('button', { name: 'Goodbye', exact: true }).click()
  await expect(page.getByRole('button', { name: `See ${name}` })).toHaveCount(0)
  expect((await api(page, '/api/inbox')).body.rows).toEqual([])
})

test('a twin takes a few taps, and there is only one', async ({ page }) => {
  await enter(page, '/vault')
  await page.getByRole('tab', { name: 'Made by you' }).click()
  await page.getByRole('button', { name: 'Imagine someone' }).click()
  const maker = page.getByRole('dialog', { name: 'Imagine someone' })
  await maker.getByRole('button', { name: /My twin/ }).click()
  await expect(maker.getByRole('group', { name: 'Lives on' })).toHaveCount(0)
  await maker.getByRole('button', { name: 'Surprise me' }).click()
  await maker.getByRole('button', { name: 'Meet my twin' }).click()
  await expect(maker.getByText('Your twin')).toBeVisible({ timeout: 15_000 })
  await maker.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByText('Your twin')).toBeVisible()
  await page.getByRole('button', { name: 'Imagine someone' }).click()
  await expect(maker.getByRole('button', { name: /My twin/ })).toBeDisabled()
})

test('nobody can be typed in, only picked', async ({ page }) => {
  await enter(page)
  const dna = { twin: false, age: '18-22', gender: 'WOMAN', roots: 'black', hair: 'braids', colour: 'black', details: [], style: 'street', job: 'skater', natures: ['funny'], talk: 'dry', role: 'friend', vibes: ['music'], name: 'Nia' }
  for (const change of [{ name: 'Somebody Famous' }, { age: '13-17' }, { job: 'spy' }]) {
    expect((await api(page, '/api/people', { dna: { ...dna, ...change } })).status).toBe(400)
  }
})
