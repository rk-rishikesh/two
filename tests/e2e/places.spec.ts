/** The other tabs, and everything that hangs off them. */
import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts'
import { api, credits, drag, enter, enterBonded, expect, tab, test } from './fixtures'

test.describe('the map', () => {
  test('shows friends openly, and one tap says hi', async ({ page }) => {
    await enter(page, '/')
    await page.getByTestId('pin-jonah').click()
    const card = page.getByTestId('peek-card')
    await expect(card).toContainText('Jonah')
    await card.getByRole('button', { name: 'Say hi' }).click()
    await page.getByRole('dialog', { name: 'You’ve met Jonah' }).getByRole('button', { name: 'Open chat' }).click()
    await expect(page).toHaveURL('/inbox/jonah')
  })
})

test('the map zooms, drags, and finds people from the row', async ({ page }) => {
  await enter(page, '/')
  const map = page.getByTestId('town-map')
  const width = () => map.evaluate((view) => view.scrollWidth)
  const before = await width()
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect.poll(width).toBeGreaterThan(before * 1.3)
  await page.getByRole('button', { name: 'Zoom out' }).click()
  await expect.poll(width).toBeLessThan(before * 1.02)
  const left = await map.evaluate((view) => view.scrollLeft)
  await drag(page, -120, 0, { x: 300, y: 330 })
  expect(await map.evaluate((view) => view.scrollLeft)).toBeGreaterThan(left + 60)
  await page.getByRole('button', { name: 'Find Juno' }).click()
  await expect(page.getByTestId('peek-card')).toContainText('Juno')
  await expect(page.getByTestId('pin-juno')).toBeInViewport()
})

test.describe('the map with a mouse', () => {
  test.use({ viewport: { width: 1440, height: 900 }, isMobile: false, hasTouch: false })

  test('is dragged by anything on it, and glides on', async ({ page }) => {
    await enter(page, '/')
    const left = () => page.getByTestId('town-map').evaluate((view) => view.scrollLeft)
    const box = (await page.getByRole('link', { name: 'After Dark' }).boundingBox())!
    // Held by a link, and still only the map moves.
    let from = { x: box.x + box.width * 0.35, y: box.y + box.height / 2 }
    // A hand that rests before it lets go does not throw the map, and a busy computer can look like one.
    await expect(async () => {
      const start = await left()
      await page.mouse.move(from.x, from.y)
      await page.mouse.down()
      await page.mouse.move(from.x - 60, from.y, { steps: 3 })
      await page.mouse.up()
      from = { x: from.x - 60, y: from.y }
      await page.waitForTimeout(700)
      const moved = (await left()) - start
      expect(moved).toBeGreaterThan(62)
    }).toPass()
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('zooms to whatever the pointer is on', async ({ page }) => {
    await enter(page, '/')
    const clock = page.getByTestId('place-clock')
    const spot = async () => {
      const { x, y, width } = (await clock.boundingBox())!
      return { x: x + width / 2, y }
    }
    const width = () => page.getByTestId('town-map').evaluate((view) => view.scrollWidth)
    const [before, wide] = [await spot(), await width()]
    await page.mouse.move(before.x, before.y + 12)
    await page.mouse.wheel(0, -200)
    await expect.poll(width).toBeGreaterThan(wide * 1.45)
    const after = await spot()
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(6)
    await clock.click()
    await expect(page.getByRole('dialog')).toBeVisible()
  })
})

test.describe('stories', () => {
  test('tap right, tap left, hold, and close', async ({ page }) => {
    await enterBonded(page, '/', ['walt'])
    await page.getByRole('button', { name: 'Find Walt' }).click()
    await page.getByTestId('peek-card').getByRole('button', { name: 'Story' }).click()
    const viewer = page.getByRole('dialog', { name: 'Walt’s story' })
    const caption = viewer.locator('.caption-strip')
    const first = await caption.textContent()
    await page.mouse.click(330, 420)
    await expect(caption).not.toHaveText(first!)
    await page.mouse.click(40, 420)
    await expect(caption).toHaveText(first!)
    await drag(page, 0, 220)
    await expect(viewer).toHaveCount(0)
  })

  test('swipe up to reply, which bonds you if you had not met', async ({ page }) => {
    await enter(page, '/')
    await page.getByRole('button', { name: 'Find Walt' }).click()
    await page.getByTestId('peek-card').getByRole('button', { name: 'Story' }).click()
    await expect(page.getByTestId('story-surface')).toBeVisible()
    // A flick, quick enough to count as a tap as well.
    await drag(page, 0, -160, { x: 195, y: 500 }, 3)
    await expect(page.getByText('Replying bonds you with Walt')).toBeVisible()
    await page.getByLabel('Reply to Walt').fill('save me a cup')
    const delivered = page.waitForResponse('**/api/matches')
    await page.getByRole('button', { name: 'Send' }).click()
    await delivered
    await page.getByRole('dialog', { name: /^You’ve met/ }).getByRole('button', { name: 'Not now' }).click()
    await expect(page.getByTestId('pin-walt')).toHaveAttribute('data-bonded', 'true')
    await page.goto('/inbox/walt')
    await expect(page.getByRole('log')).toContainText('save me a cup')
  })
})

test('a text that arrives while you are elsewhere drops in, and leads to the chat', async ({ page }) => {
  test.setTimeout(45_000)
  await enterBonded(page, '/', ['walt'])
  // The first look after a page opens only learns what is there, so the text comes with the second.
  let load = 0
  let looksAt = 0
  page.on('framenavigated', () => {
    load++
    looksAt = 0
  })
  await page.route('**/api/inbox', async (route) => {
    const from = load
    const response = await route.fetch()
    const { rows } = await response.json()
    if (looksAt > 0) Object.assign(rows[0], { status: 'new-chat', at: new Date(Date.now() + 1000).toISOString(), preview: 'the kettle is in b flat' })
    await route.fulfill({ response, json: { rows } })
    if (from === load) looksAt++
  })
  await page.reload()
  await expect(page.getByRole('button', { name: 'Find Walt' })).toBeVisible()
  const banner = page.getByTestId('new-message')
  await expect(banner).toContainText('the kettle is in b flat', { timeout: 30_000 })
  await banner.click()
  await expect(page).toHaveURL('/inbox/walt')
  await expect(banner).toHaveCount(0)
})

test.describe('a place on the map', () => {
  const busy = '[data-testid^="place-"]:not([data-busy="0"])'

  test('plays what the people there posted', async ({ page }) => {
    await enter(page, '/')
    const place = page.locator(busy).first()
    const name = (await place.getAttribute('aria-label'))!.split(',')[0]
    await place.click()
    const viewer = page.getByRole('dialog', { name })
    await expect(viewer.getByTestId('story-surface')).toBeVisible()
    await viewer.getByRole('button', { name: 'Close' }).click()
    await expect(viewer).toHaveCount(0)

    await page.locator('[data-testid^="place-"][data-busy="0"]').first().click()
    await expect(page.getByRole('dialog')).toContainText('Nobody’s here right now')
    await page.getByRole('button', { name: 'Close' }).click()

    await expect(page.getByRole('dialog')).toHaveCount(0)

    // Streets near a place count as that place. The map answers for them, so no pin or button is in the way.
    await page.getByTestId('place-kitchen').evaluate((mark) => mark.scrollIntoView({ block: 'center', inline: 'center' }))
    const walts = (await page.getByTestId('place-kitchen').boundingBox())!
    const street = await page.evaluate(({ x, y }) => {
      for (const radius of [36, 44, 52, 60])
        for (let turn = 0; turn < 16; turn++) {
          const point = { x: x + radius * Math.cos((turn * Math.PI) / 8), y: y + radius * Math.sin((turn * Math.PI) / 8) }
          const hit = document.elementFromPoint(point.x, point.y)
          if (hit?.closest('.town') && !hit.closest('button, a')) return point
        }
      throw new Error('No free street beside the kitchen')
    }, { x: walts.x + walts.width / 2, y: walts.y + walts.height / 2 })
    await page.mouse.click(street.x, street.y)
    await expect(page.getByRole('dialog', { name: 'Walt’s Kitchen' })).toBeVisible()
  })

  test('has someone there take one, and shows it when it is ready', async ({ page }) => {
    const asked: string[] = []
    let place = ''
    let ready = false
    await page.route('**/api/stories', async (route) => {
      if (route.request().method() === 'POST') asked.push(route.request().postDataJSON().slug)
      const frame = { id: 'new-one', url: '/media/town/shop.webp', caption: 'you should be here', durationMs: 60_000, at: new Date().toISOString(), place }
      const people = ['walt', 'jonah', 'bee', 'noor', 'selene', 'omar', 'juno', 'wren', 'mika', 'dev', 'zuri', 'leo', 'kai', 'amara', 'tess', 'ash', 'rio', 'ivy', 'priya', 'theo', 'kit', 'margot'].map((slug) => {
        const taken = ready && slug === asked[0]
        return { slug, frames: taken ? [frame] : [], fresh: taken, making: asked.includes(slug) && !taken, failed: false }
      })
      await route.fulfill({ json: { live: true, people } })
    })
    await enter(page, '/')
    const mark = page.locator(busy).first()
    place = (await mark.getAttribute('aria-label'))!.split(',')[0]
    await mark.click()
    const viewer = page.getByRole('dialog', { name: place })
    await expect(viewer.getByRole('status')).toContainText('taking one now')
    // Nobody has to press anything.
    ready = true
    await expect(viewer.getByText('you should be here')).toBeVisible()
    expect(asked.length).toBeLessThanOrEqual(2)
    await viewer.getByRole('button', { name: 'Close' }).click()
    // Its picture is on the map now, and has been seen.
    await expect(mark.locator('img')).toBeVisible()
    await expect(mark).not.toHaveAccessibleName(/new pictures/)
  })
})

test.describe('your profile', () => {
  test('stops people texting first, and remembers it', async ({ page }) => {
    await enter(page, '/vault')
    await page.getByRole('tab', { name: 'Settings' }).click()
    const texts = page.getByRole('switch', { name: /People can text you first/ })
    await expect(texts).toBeChecked()
    await texts.click()
    await expect(texts).not.toBeChecked()
    await page.reload()
    await page.getByRole('tab', { name: 'Settings' }).click()
    await expect(texts).not.toBeChecked()
  })

  test('shows what you saved until you forget it', async ({ page }) => {
    await enterBonded(page, '/vault')
    await expect(page.getByText('Nothing saved yet')).toBeVisible()
    const { body } = await api(page, '/api/matches/walt')
    const line = body.messages.find(({ kind, text }: { kind: string; text: string | null }) => kind === 'text' && text)
    expect((await api(page, `/api/messages/${line.id}/lore`, { saved: true })).status).toBe(200)
    await page.reload()
    const saved = page.getByTestId('kept')
    await expect(saved).toContainText('Walt said')
    await expect(saved).toContainText(line.text)
    await expect(saved.getByRole('link', { name: 'Open chat' })).toHaveAttribute('href', '/inbox/walt')
    await saved.getByRole('button', { name: /^Forget:/ }).click()
    await expect(page.getByText('Nothing saved yet')).toBeVisible()
  })

  test('tops up in test mode', async ({ page }) => {
    await enter(page, '/vault')
    await expect(credits(page)).toHaveText('25')
    await page.getByRole('button', { name: 'Get credits' }).click()
    await page.getByRole('button', { name: 'Pay 10 USDC' }).click()
    await expect(credits(page)).toHaveText('145')
  })

  test('keeps your own AI key in this browser and sends it only with a chat', async ({ page }) => {
    const bodies: { url: string; data: string }[] = []
    page.on('request', (request) => bodies.push({ url: new URL(request.url()).pathname, data: request.postData() ?? '' }))
    // Answered here, so the made-up key never leaves this machine.
    await page.route('**/api/chat', (route) => route.fulfill({ contentType: 'text/event-stream', body: 'data: {"type":"error","code":"auth","message":"Your key was refused. Check it in your Profile."}\n\n' }))
    await enterBonded(page, '/vault')
    await page.getByRole('tab', { name: 'Settings' }).click()
    await page.getByRole('button', { name: 'Use my own key' }).click()
    await page.getByLabel('Model').fill('vendor/some-model')
    await page.getByLabel('API key').fill('sk-visitor-secret')
    await page.getByRole('button', { name: 'Save key' }).click()
    await expect(page.getByText('Replies come from vendor/some-model on OpenRouter')).toBeVisible()

    await page.goto('/inbox/walt')
    await page.getByLabel('Message Walt').fill('hi')
    await page.getByRole('button', { name: 'Send' }).click()
    await expect(page.getByText('Your key was refused.')).toBeVisible()
    const carriers = bodies.filter(({ data, url }) => data.includes('sk-visitor-secret') || url.includes('sk-visitor-secret'))
    expect(carriers.map(({ url }) => url)).toEqual(['/api/chat'])

    await page.goto('/vault')
    await page.getByRole('tab', { name: 'Settings' }).click()
    await page.getByRole('button', { name: 'Remove my key' }).click()
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('sk-visitor-secret')
  })

  test('links a Base wallet', async ({ page }) => {
    const account = privateKeyToAccount(generatePrivateKey())
    await page.exposeFunction('signForTest', (message: `0x${string}`) => account.signMessage({ message: { raw: message } }))
    await page.addInitScript((address) => {
      const provider = {
        request: async ({ method, params }: { method: string; params?: string[] }) => {
          if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [address]
          if (method === 'personal_sign') return (window as unknown as { signForTest: (message: string) => Promise<string> }).signForTest(params![0])
          return null
        },
        on: () => {},
      }
      Object.assign(window, { ethereum: provider })
    }, account.address)
    await enter(page, '/vault')
    await page.getByRole('tab', { name: 'Settings' }).click()
    await page.getByRole('button', { name: 'Base' }).click()
    await expect(page.getByText('Base wallet')).toBeVisible()
    await expect(page.getByText(account.address.slice(-4))).toBeVisible()
    await page.reload()
    await page.getByRole('tab', { name: 'Settings' }).click()
    await expect(page.getByText('Base wallet')).toBeVisible()
  })

  test.describe('without a wallet or a mail provider', () => {
    test.use({ expectedErrors: [/503 .*api\/auth\/email/] })
    test('says so', async ({ page }) => {
      await enter(page, '/vault')
      await page.getByRole('tab', { name: 'Settings' }).click()
      await page.getByRole('button', { name: 'Solana' }).click()
      await expect(page.getByRole('status')).toContainText('No wallet found')
      await page.getByLabel('Email').fill('someone@example.com')
      await page.getByRole('button', { name: 'Link' }).click()
      await expect(page.getByRole('status')).toContainText('Email sign-in isn’t open yet.')
    })
  })
})

test('the dock takes you everywhere without reloading', async ({ page }) => {
  await enter(page)
  await page.evaluate(() => Object.assign(window, { sameDocument: true }))
  for (const [name, path] of [['Murmur', '/murmur'], ['People', '/discover'], ['Chats', '/inbox'], ['Profile', '/vault'], ['Town', '/']]) {
    await tab(page, name).click()
    await expect(page).toHaveURL(path)
    await expect(tab(page, name)).toHaveAttribute('aria-current', 'page')
  }
  expect(await page.evaluate(() => 'sameDocument' in window)).toBe(true)
})
