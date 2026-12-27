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
      await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link')).toHaveCount(5)
    }
  })

  test.describe('on a desktop', () => {
    test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false })

    test('uses the whole window, with the menu floating over it', async ({ page }) => {
      await enter(page)
      expect(await page.locator(frame).boundingBox()).toEqual({ x: 0, y: 0, width: 1280, height: 800 })
      await page.goto('/')
      expect((await page.getByTestId('town-map').boundingBox())!).toEqual({ x: 0, y: 0, width: 1280, height: 800 })
      const menu = (await page.getByRole('navigation', { name: 'Main' }).boundingBox())!
      expect(menu.x + menu.width / 2).toBeCloseTo(640, 0)
      for (const path of ['/', '/inbox', '/discover', '/vault']) {
        await page.goto(path)
        expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])).toEqual([1280, 800])
      }
    })

    test('has one of them on the screen, and everybody else a face away', async ({ page }) => {
      await enter(page)
      const faces = page.getByRole('list', { name: 'Everyone in town' })
      await expect(faces.getByRole('listitem')).toHaveCount(23)
      await faces.getByRole('button', { name: 'Omar' }).click()
      await expect(page.getByRole('main').getByRole('heading', { level: 2 })).toContainText('Omar')
      await page.keyboard.press('ArrowRight')
      await expect(faces.getByRole('button', { name: 'Omar' })).toHaveAttribute('aria-pressed', 'false')
      await faces.getByRole('button', { name: 'Walt' }).click()
      await page.getByRole('button', { name: 'Say hi to Walt' }).click()
      await page.getByRole('dialog', { name: 'You’ve met Walt' }).getByRole('button', { name: 'Not now' }).click()
      await expect(page.getByRole('main').getByRole('link', { name: 'Open chat' })).toHaveAttribute('href', '/inbox/walt')
    })

    test('has the chats next to the one that is open', async ({ page }) => {
      await enterBonded(page, '/inbox', ['walt', 'omar'])
      await page.getByRole('navigation', { name: 'Your chats' }).getByRole('button', { name: /Walt/ }).click()
      await page.getByRole('link', { name: 'Open chat with Walt' }).click()
      await expect(page.getByLabel('Message Walt')).toBeVisible()
      await expect(page.getByRole('main').getByRole('link', { name: /Omar/ })).toBeVisible()
      await expect(page.getByRole('main').getByRole('link', { name: /Walt/ })).toHaveAttribute('aria-current', 'page')
      await expect(page.getByRole('link', { name: 'Back to chats' })).toBeHidden()
    })

    test('opens a story in a window in the middle, which a click beside it closes', async ({ page }) => {
      await enter(page, '/')
      await page.getByTestId('pin-walt').click()
      await page.getByTestId('peek-card').getByRole('button', { name: 'Story' }).click()
      // Down the right side, so the town stays in view.
      await expect.poll(() => page.getByRole('dialog').boundingBox()).toEqual({ x: 1280 - 460 - 24, y: 24, width: 460, height: 800 - 48 })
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

test.describe('coming in', () => {
  test('starts with the town and not with a warning, and is remembered', async ({ page, context }) => {
    await page.goto('/')
    const welcome = page.getByRole('dialog', { name: 'The last bus is about to leave.' })
    await expect(welcome).toContainText('Some parts are 18+')
    await expect(welcome.getByRole('button')).toHaveText(['Get on the bus', 'Skip'])
    await expect(page.locator('.app-content')).toHaveAttribute('inert')
    expect(await context.cookies()).toEqual([])

    const saved = page.waitForResponse('**/api/taste')
    await welcome.getByRole('button', { name: 'Skip' }).click()
    await saved
    await expect(welcome).toHaveCount(0)
    await page.reload()
    await expect(page.getByTestId('pin-jonah')).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('asks about age once, when they first say hi', async ({ page }) => {
    await enter(page, '/discover', { asked: false })
    const hi = page.getByRole('button', { name: /^Say hi to/ }).first()
    const question = page.getByRole('dialog', { name: 'Are you 18 or over?' })
    await hi.click()
    await question.getByRole('button', { name: 'Not now' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await hi.click()
    await question.getByRole('button', { name: 'Yes, I’m 18 or over' }).click()
    await page.getByRole('dialog', { name: /^You’ve met/ }).getByRole('button', { name: 'Open chat' }).click()
    await expect(page).toHaveURL(/\/inbox\//)
    // The account knows now, and is not asked again.
    expect((await api(page, '/api/matches', { slug: 'walt' })).status).toBeLessThan(300)
  })
})

test.describe('someone under 18', () => {
  test.use({ expectedErrors: [/403/] })
  test('keeps the town and the case, and gets no chats', async ({ page }) => {
    await enter(page, '/discover', { asked: false })
    const hi = page.getByRole('button', { name: /^Say hi to/ }).first()
    await hi.click()
    await page.getByRole('button', { name: 'No, I’m under 18' }).click()
    const closed = page.getByRole('dialog', { name: 'Chats stay closed for you' })
    await closed.getByRole('button', { name: 'Back to town' }).click()
    await page.reload()
    await hi.click()
    await expect(closed).toBeVisible()
    await expect(page.getByRole('button', { name: /Yes/ })).toHaveCount(0)
    // The server holds it too, whatever the page does.
    for (const [path, body] of [['/api/matches', { slug: 'walt' }], ['/api/chat', { slug: 'walt', text: 'hi' }], ['/api/snap/generate', { slug: 'walt', vibe: 'smile' }], ['/api/table', { with: 'walt' }], ['/api/cards', { slug: 'selene', spread: 'daily' }], ['/api/people', { dna: {} }]] as const) {
      expect(await api(page, path, body), path).toMatchObject({ status: 403, body: { error: { code: 'age_required' } } })
    }
    expect((await api(page, '/api/case')).status).toBe(200)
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
