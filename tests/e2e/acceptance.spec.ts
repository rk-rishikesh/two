/** What has to work before anything else matters. */
import { api, drag, enter, enterBonded, expect, replied, say, test } from './fixtures'

test.describe('renders as a mobile-first PWA', () => {
  const frame = '.frame'

  test('full-bleed on a phone', async ({ page }) => {
    await enter(page)
    for (const path of ['/', '/inbox', '/discover', '/vault']) {
      await page.goto(path)
      expect(await page.locator(frame).boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 844 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
      await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveCount(4)
    }
  })

  test.describe('on a desktop', () => {
    test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false })

    test('uses the whole window, with the menu down the side', async ({ page }) => {
      await enter(page)
      expect(await page.locator(frame).boundingBox()).toEqual({ x: 0, y: 0, width: 1280, height: 800 })
      const menu = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!
      expect(menu).toMatchObject({ x: 0, y: 0, height: 800 })
      for (const path of ['/', '/inbox', '/discover', '/vault']) {
        await page.goto(path)
        expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([1280, 800])
      }
    })

    test('shows everybody at once, and what they are up to', async ({ page }) => {
      await enter(page)
      await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(16)
      await page.getByRole('button', { name: 'Say hi to Walt' }).click()
      await page.getByRole('dialog', { name: 'You’ve met Walt' }).getByRole('button', { name: 'Not now' }).click()
      await expect(page.getByRole('main').getByRole('link', { name: 'Open chat' })).toHaveAttribute('href', '/inbox/walt')
    })

    test('has the chats next to the one that is open', async ({ page }) => {
      await enterBonded(page, '/inbox', ['walt', 'omar'])
      await expect(page.getByText('Pick a chat to open it here.')).toBeVisible()
      await page.getByRole('main').getByRole('link', { name: /Walt/ }).click()
      await expect(page.getByLabel('Message Walt')).toBeVisible()
      await expect(page.getByRole('main').getByRole('link', { name: /Omar/ })).toBeVisible()
      await expect(page.getByRole('main').getByRole('link', { name: /Walt/ })).toHaveAttribute('aria-current', 'page')
      await expect(page.getByRole('link', { name: 'Back to chats' })).toBeHidden()
    })

    test('opens a story in a window in the middle, which a click beside it closes', async ({ page }) => {
      await enter(page, '/')
      await page.getByRole('button', { name: 'Find Walt' }).click()
      await page.getByTestId('peek-card').getByRole('button', { name: 'Story' }).click()
      const box = (await page.getByRole('dialog').boundingBox())!
      expect(box.width).toBe(460)
      expect(box.x).toBe(410)
      await page.mouse.click(60, 400)
      await expect(page.getByRole('dialog')).toHaveCount(0)
    })
  })

  test.describe('without a connection', () => {
    test.use({ expectedErrors: [/ERR_INTERNET_DISCONNECTED/] })
    test('installs, and says so when it is offline', async ({ page, context }) => {
      await enter(page)
      const manifest = await (await page.request.get((await page.locator('link[rel=manifest]').getAttribute('href'))!)).json()
      expect(manifest).toMatchObject({ display: 'standalone', start_url: '/', background_color: '#14120f' })
      expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']))
      expect(manifest.icons.some((icon: { purpose?: string }) => icon.purpose === 'maskable')).toBe(true)
      for (const icon of manifest.icons) expect((await page.request.get(icon.src)).status()).toBe(200)

      await page.evaluate(() => navigator.serviceWorker.ready)
      await page.reload()
      await context.setOffline(true)
      await page.goto('/inbox').catch(() => {})
      await expect(page.getByRole('heading')).toContainText(/signal|offline/i)
      await context.setOffline(false)
    })
  })
})

test.describe('the age gate', () => {
  test('comes first, takes one tap, and is remembered', async ({ page, context }) => {
    await page.goto('/')
    const gate = page.getByRole('dialog')
    await expect(gate).toContainText('18+')
    await expect(page.locator('.app-content')).toHaveAttribute('inert')
    expect(await context.cookies()).toEqual([])

    const session = page.waitForResponse('**/api/session')
    await gate.getByRole('button', { name: 'I’m 18+. Enter Spirits.world' }).click()
    await session
    await page.getByRole('button', { name: 'Skip' }).click()
    await expect(gate).toHaveCount(0)
    expect(await page.evaluate(() => Object.keys(localStorage).some((key) => /age/i.test(key)))).toBe(true)

    await page.reload()
    await expect(page.getByTestId('pin-jonah')).toBeVisible()
    await expect(gate).toHaveCount(0)
  })

  test('turns away anyone who says they are under 18', async ({ page, context }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'I’m under 18' }).click()
    await expect(page.getByRole('dialog')).toContainText('Then this isn’t for you')
    await expect(page.getByRole('button', { name: /Enter/ })).toHaveCount(0)
    expect(await context.cookies()).toEqual([])
  })
})

test('a cold visitor is talking to someone inside 15 seconds', async ({ page }) => {
  const arrived = Date.now()
  await enter(page)
  await page.getByRole('button', { name: /^Say hi to/ }).first().click()
  const dialog = page.getByRole('dialog', { name: /^You’ve met/ })
  const name = (await dialog.getAttribute('aria-label'))!.replace('You’ve met ', '')
  await dialog.getByRole('button', { name: 'Open chat' }).click()
  await say(page, name, 'is it always this quiet here?')
  await replied(page)
  expect(Date.now() - arrived).toBeLessThan(15_000)
})

test.describe('going through people one at a time', () => {
  const top = (page: import('@playwright/test').Page) => page.getByRole('button', { name: /^Say hi to/ }).first()

  test('a swipe left is later, a swipe right says hi', async ({ page }) => {
    await enter(page)
    const first = (await top(page).getAttribute('aria-label'))!
    await drag(page, -180)
    await expect(top(page)).not.toHaveAccessibleName(first)
    const second = (await top(page).getAttribute('aria-label'))!
    await drag(page, 40)
    await expect(top(page)).toHaveAccessibleName(second)
    await drag(page, 180)
    await page.getByRole('dialog', { name: /^You’ve met/ }).getByRole('button', { name: 'Not now' }).click()
    await expect(top(page)).not.toHaveAccessibleName(second)
  })

  test('works from a keyboard', async ({ page }) => {
    await enter(page)
    const first = (await top(page).getAttribute('aria-label'))!
    await page.keyboard.press('ArrowLeft')
    await expect(top(page)).not.toHaveAccessibleName(first)
    await page.keyboard.press('ArrowRight')
    await expect(page.getByRole('dialog', { name: /^You’ve met/ })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})

test.describe('the inbox', () => {
  test('starts with one thing to do', async ({ page }) => {
    await enter(page, '/inbox')
    await expect(page.getByText('Nobody to text yet')).toBeVisible()
    await page.getByRole('link', { name: 'Go into town' }).click()
    await expect(page).toHaveURL('/')
  })

  test('keeps a reply that lands after you left', async ({ page }) => {
    await enterBonded(page, '/inbox/walt')
    await say(page, 'Walt', 'talk to me later')
    await expect(page.getByLabel('Walt is typing').or(page.getByTestId('streaming'))).toBeVisible()
    await page.getByRole('link', { name: 'Back to chats' }).click()
    await expect.poll(async () => (await api(page, '/api/matches/walt')).body.messages.at(-1).role).toBe('spirit')
  })
})
