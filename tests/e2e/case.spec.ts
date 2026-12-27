/** The Weekly Case and the page that shows who is thinking. No model is connected here, so it is the spare case, told in its own words. */
import type { Page } from '@playwright/test'
import { api, enter, expect, test } from './fixtures'

async function open(page: Page) {
  await enter(page, '/')
  // A phone may not show the place where it happened, so it has a card as well.
  if (page.viewportSize()!.width < 1000) await page.getByTestId('case-card').getByRole('button').click()
  else await page.getByTestId('case-mark').click()
  return page.getByRole('dialog', { name: 'The Weekly Case' })
}

for (const [name, viewport] of [['a phone', { width: 390, height: 844 }], ['a desktop', { width: 1280, height: 800 }]] as const) {
  test.describe(`on ${name}`, () => {
    test.use({ viewport, isMobile: viewport.width < 1000, hasTouch: viewport.width < 1000 })

    test('ask around, get it wrong once, and solve it', async ({ page }) => {
      const dialog = await open(page)
      const notebook = dialog.getByRole('button', { name: 'Notebook', exact: true })
      await expect(notebook).toHaveText('1 clue')
      await dialog.getByRole('button', { name: 'Start asking' }).click()
      const people = dialog.getByRole('group', { name: 'Who to ask' })
      for (const person of await people.getByRole('button').all()) await expect(person).toContainText('3 more to say')

      await people.getByRole('button', { name: /Mika/ }).click()
      await dialog.getByRole('button', { name: 'Where were you when it happened?' }).click()
      await expect(dialog.getByRole('log')).toContainText('on the counter, seven until ten')
      await dialog.getByLabel('Message Mika').fill('and who came in?')
      await dialog.getByRole('button', { name: 'Send' }).click()
      await expect(dialog.getByRole('log')).toContainText('She never left it')
      await expect(notebook).toHaveText('3 clues')
      await notebook.click()
      const pages = dialog.getByRole('region', { name: 'Notebook' })
      await expect(pages.getByRole('list').first().getByRole('listitem')).toHaveCount(3)
      await expect(pages).toContainText('on the counter, seven until ten')
      await pages.getByRole('button', { name: 'Close the notebook' }).click()
      await expect(pages).toHaveCount(0)
      await expect(people.getByRole('button', { name: /Mika/ })).toContainText('1 more to say')

      await dialog.getByRole('button', { name: 'Accuse' }).click()
      await dialog.getByRole('button', { name: 'It was Zuri' }).click()
      await expect(dialog.getByRole('alert')).toContainText('It wasn’t Zuri. You have one more try.')
      expect(JSON.stringify((await api(page, '/api/case')).body)).not.toContain('culprit')
      await dialog.getByRole('button', { name: 'Accuse' }).click()
      await expect(dialog.getByRole('button', { name: 'It was Zuri' })).toHaveCount(0)
      await dialog.getByRole('button', { name: 'It was Leo' }).click()
      const answer = dialog.getByRole('region', { name: 'The answer' })
      await expect(answer).toContainText('You solved it')
      await expect(answer).toBeInViewport()
      await expect(dialog.getByRole('button', { name: 'Accuse' })).toHaveCount(0)

      await page.reload()
      await expect(page.getByTestId('case-zone')).toHaveCount(0)
      await page.getByTestId('case-mark').click()
      await expect(answer).toContainText('It was Leo.')
    })
  })
}

test('who is thinking is open to everybody', async ({ page }) => {
  await page.route('**/api/thinking', (route) =>
    route.fulfill({
      json: {
        provider: 'chutes',
        subnet: 64,
        hippius: true,
        today: { calls: 12, failed: 1, rescued: 1, tokens: 23456, usd: 0.0042 },
        budget: { all: { spent: 0.5, limit: 5 }, town: { spent: 0.25, limit: 1 } },
        models: [{ model: 'google/gemma-4-31B-turbo-TEE', calls: 11, failed: 0, tookMs: 2100, tokens: 23456, usd: 0.0042, jobs: [{ job: 'look', calls: 9 }, { job: 'life', calls: 2 }], hours: [0, 4, 7] }],
        recent: [{ id: 'x', job: 'life', model: 'google/gemma-4-26B-A4B-it-TEE', provider: 'chutes', stoodIn: false, ok: false, error: 'rate_limited', firstMs: null, tookMs: 300, inputTokens: 0, outputTokens: 0, usd: 0, isEstimate: false, at: new Date().toISOString(), scene: null }],
      },
    }),
  )
  await enter(page, '/')
  await page.getByRole('button', { name: 'Who is thinking?' }).click()
  const dialog = page.getByRole('dialog', { name: 'Who is thinking?' })
  await expect(dialog).toContainText('subnet 64 of Bittensor')
  await expect(dialog).toContainText('kept with Hippius, subnet 75')
  await expect(dialog.getByRole('region', { name: /The Inspector/ })).toContainText('2.1 s')
  await expect(dialog.getByRole('meter', { name: /Town life/ })).toHaveAttribute('aria-valuenow', '25')
  await expect(dialog).toContainText('was too busy')
})
