/** The chats: texts on The Corner, cards at The Observatory. */
import { api, enter, enterBonded, expect, replied, say, test } from './fixtures'
import type { Page } from '@playwright/test'

async function meet(page: Page, slug: string) {
  await enter(page, '/')
  expect((await api(page, '/api/matches', { slug })).status).toBe(201)
  await page.goto(`/inbox/${slug}`)
}

test('texting has bubbles and reactions, and the chat is still there tomorrow', async ({ page }) => {
  await meet(page, 'jonah')
  const theirs = page.locator('[data-role=spirit]')
  await expect(theirs.first()).toContainText('is a hot dog a sandwich')
  await expect(page.getByRole('button', { name: 'Snap Jonah' })).toHaveCount(0)
  await say(page, 'Jonah', 'it is a taco')
  await replied(page)
  const bubble = page.locator('[data-role=user] p').last()
  await expect(bubble).toHaveCSS('background-color', 'rgb(243, 234, 216)')
  expect((await bubble.boundingBox())!.x).toBeGreaterThan(195)

  await theirs.last().getByRole('button', { name: 'React or save' }).click()
  const stored = page.waitForResponse('**/reaction')
  await page.getByRole('button', { name: 'React 😂' }).click()
  await stored
  await page.getByRole('link', { name: 'Back to chats' }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Jonah' })).toBeVisible()
  await page.goto('/inbox/jonah')
  await expect(page.getByRole('log')).toContainText('it is a taco')
  await page.getByRole('button', { name: 'You reacted 😂. Take it back' }).click()
  await expect(page.getByRole('button', { name: /You reacted/ })).toHaveCount(0)
})

test('a card reader has one waiting, turns it over, and talks about it', async ({ page }) => {
  await meet(page, 'omar')
  await page.goto('/inbox')
  await expect(page.getByRole('listitem').filter({ hasText: 'Omar' })).toContainText('New Card')
  await page.getByRole('link', { name: /Omar/ }).click()
  await expect(page.getByRole('button', { name: 'Ask Omar what it means' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Turn over the card' }).click()
  await page.getByRole('button', { name: 'Ask Omar what it means' }).click()
  await replied(page)
  await expect(page.locator('[data-role=user]')).toContainText('read this one for me?')

  // The one that was waiting was today's.
  const draw = page.getByRole('group', { name: 'Draw' })
  await draw.getByRole('button', { name: 'Today’s card' }).click()
  await expect(page.getByRole('status')).toContainText('One a day')
  await draw.getByRole('button', { name: 'Three cards' }).click()
  await page.getByRole('button', { name: 'Turn over the cards' }).click()
  await expect(page.getByText('Behind you')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ask Omar what they mean' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('figure')).toHaveCount(4)
})

test('past the daily messages, more are one tap away and the line is not lost', async ({ page, expectedErrors }) => {
  expectedErrors.push(/402/)
  await meet(page, 'walt')
  let refused = 0
  await page.route('**/api/chat', (route) =>
    refused++ ? route.fallback() : route.fulfill({ status: 402, json: { error: { code: 'daily_limit', message: 'That’s your 100 free messages for today.' } } }),
  )
  await say(page, 'Walt', 'one more thing')
  await expect(page.getByRole('alert').filter({ hasText: 'free messages for today' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0)
  await page.getByRole('button', { name: '20 more for 1 credit' }).click()
  await replied(page)
  await expect(page.locator('[data-role=user]')).toContainText('one more thing')
  expect((await api(page, '/api/me')).body).toMatchObject({ credits: 24, allowance: { free: 99, paid: 20 } })
})

test('says so before the messages run out', async ({ page }) => {
  await meet(page, 'walt')
  await page.route('**/api/me', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, json: { ...(await response.json()), allowance: { free: 3, paid: 0 } } })
  })
  await page.reload()
  await expect(page.getByText('3 messages left today')).toBeVisible()
})

test('nobody is heard outside a chat', async ({ page }) => {
  await enter(page, '/discover')
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: /voice/i })).toHaveCount(0)
})

test('a reply can be a voice note', async ({ page }) => {
  await enter(page, '/discover')
  expect((await api(page, '/api/matches', { slug: 'walt' })).status).toBe(201)
  await page.goto('/inbox/walt')
  const base = { snap: null, cards: [], offer: null, reaction: null, saved: false, createdAt: new Date().toISOString() }
  const id = '00000000-0000-4000-8000-000000000001'
  const events = [
    { type: 'ack', message: { ...base, id: '00000000-0000-4000-8000-000000000002', role: 'user', kind: 'text', text: 'say it out loud', voice: null, opened: true }, streak: { count: 1, atRisk: false }, allowance: { free: 99, paid: 0 }, level: 0, closer: false },
    { type: 'recording' },
    { type: 'done', message: { ...base, id, role: 'spirit', kind: 'voice', text: 'Kettle is on.', voice: { url: `/api/messages/${id}/voice`, ms: 4200 }, opened: false } },
  ]
  await page.route('**/api/chat', (route) => route.fulfill({ contentType: 'text/event-stream', body: events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('') }))
  await page.route(`**/api/messages/${id}/open`, (route) => route.fulfill({ json: { ok: true } }))
  const audio = page.waitForRequest(`**/api/messages/${id}/voice`)
  await page.route(`**/api/messages/${id}/voice`, (route) => route.fulfill({ path: 'public/media/spirits/walt/voice.mp3', contentType: 'audio/mpeg' }))

  await expect(page.getByRole('button', { name: 'Play voice note' })).toBeVisible()
  await page.getByRole('textbox').fill('say it out loud')
  await page.getByRole('textbox').press('Enter')
  const note = page.getByRole('button', { name: 'Play voice note' }).last()
  await expect(note).toContainText('0:04')
  await expect(page.getByText('Kettle is on.')).toHaveCount(0)
  await note.click()
  await audio
  await expect(page.getByRole('button', { name: 'Stop voice note' })).toBeVisible()
  // The words, for anyone who cannot listen.
  await expect(page.getByText('“Kettle is on.”')).toBeVisible()
  await expect(page.getByText('No answer yet')).toHaveCount(0)
})

test('a friend sends a photo when asked, once it is paid for', async ({ page }) => {
  await meet(page, 'walt')
  await say(page, 'Walt', 'show me what you’re eating')
  await replied(page)
  const offer = page.getByRole('button', { name: 'Get Walt’s picture for 5 credits' })
  await expect(offer).toBeVisible()
  await page.reload()
  await offer.click()
  await expect(offer).toHaveCount(0)
  const photo = page.getByRole('button', { name: 'Photo from Walt: supper, or breakfast' })
  await expect(photo).toBeVisible()
  await expect.poll(() => photo.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(100)
  expect((await api(page, '/api/me')).body.credits).toBe(20)
  await photo.click()
  await expect(page.getByRole('dialog', { name: 'Snap' })).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).click()
  // Unlike a snap, it stays.
  await page.goto('/inbox')
  await page.goto('/inbox/walt')
  await expect(photo).toBeVisible()
})

test('a friend sends you to someone, who already knows who sent you', async ({ page }) => {
  await meet(page, 'bee')
  const base = { snap: null, cards: [], offer: null, reaction: null, saved: false, voice: null, kind: 'text', opened: true, createdAt: new Date().toISOString() }
  const events = [
    { type: 'ack', message: { ...base, id: '00000000-0000-4000-8000-000000000011', role: 'user', text: 'i like old radios' }, streak: { count: 1, atRisk: false }, allowance: { free: 99, paid: 0 }, level: 1, closer: true },
    { type: 'done', message: { ...base, id: '00000000-0000-4000-8000-000000000012', role: 'spirit', text: 'Then go and see Walt. Say I sent you.' }, introduction: 'walt' },
  ]
  await page.route('**/api/chat', (route) => route.fulfill({ contentType: 'text/event-stream', body: events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('') }))
  await expect(page.getByRole('button', { name: 'Play voice note' })).toBeVisible()
  await page.getByRole('textbox').fill('i like old radios')
  await page.getByRole('textbox').press('Enter')
  await expect(page.getByText('Bee knows your face now')).toBeVisible()
  await expect(page.locator('header').getByText(/Familiar face/)).toBeVisible()
  const card = page.getByRole('region', { name: 'Bee wants you to meet Walt' })
  await expect(card).toBeVisible()
  // It belongs to those words. Once the talk moves on, it is gone.
  let last = 'Then go and see Walt. Say I sent you.'
  await page.route('**/api/matches/bee', async (route) => {
    const response = await route.fetch()
    const thread = await response.json()
    await route.fulfill({ response, json: { ...thread, introduction: 'walt', messages: [...thread.messages, { ...base, go: null, id: '00000000-0000-4000-8000-000000000013', role: 'spirit', text: last }] } })
  })
  last = 'So, that sofa.'
  await page.reload()
  await expect(page.getByText('So, that sofa.')).toBeVisible()
  await expect(card).toBeHidden()
  last = 'Really, go and see Walt.'
  await page.reload()
  await expect(card).toBeVisible()
  const said = page.waitForResponse('**/api/matches')
  await card.getByRole('button', { name: 'Say hi' }).click()
  await expect(page.getByRole('dialog', { name: 'You’ve met Walt' })).toBeVisible()
  await said
  await page.goto('/inbox/walt')
  await expect(page.getByText('Bee said I should come and find you.')).toBeVisible()
})

test('Discover starts with whoever a friend told you about', async ({ page }) => {
  await meet(page, 'bee')
  await page.route('**/api/inbox', async (route) => {
    const response = await route.fetch()
    const { rows } = await response.json()
    await route.fulfill({ response, json: { rows: rows.map((row: object) => ({ ...row, level: 2 })), introductions: [{ by: 'bee', slug: 'walt' }] } })
  })
  await page.goto('/inbox')
  await expect(page.getByRole('link', { name: /Bee\s*Friend/ })).toBeVisible()
  await page.goto('/discover')
  await expect(page.getByRole('article').getByText('Bee thinks you’d get on')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Say hi to Walt', exact: true })).toBeVisible()
})

test('a message sent before the chat has loaded does not leave it empty', async ({ page }) => {
  await meet(page, 'walt')
  let hold = true
  await page.route('**/api/matches/walt', async (route) => {
    while (hold) await new Promise((resolve) => setTimeout(resolve, 50))
    await route.fallback()
  })
  await page.reload()
  await say(page, 'Walt', 'quick one')
  await expect(page.getByTestId('streaming')).toBeVisible()
  hold = false
  await expect(page.locator('[data-role=user]')).toContainText('quick one')
  await expect(page.locator('[data-role=spirit]').first()).toBeVisible()
})

/** Answers the chat route with a set reply. */
async function script(page: Page, reply: string) {
  await page.route('**/api/chat', async (route) => {
    const { text } = route.request().postDataJSON() as { text: string }
    const message = (id: string, role: string, said: string) => ({ id, role, kind: 'text', text: said, snap: null, voice: null, saved: false, opened: true, reaction: null, createdAt: new Date().toISOString() })
    const events = [
      { type: 'ack', message: message('mine', 'user', text), streak: { count: 0, status: 'none' }, allowance: null, level: 0, closer: false },
      { type: 'delta', text: reply },
      { type: 'done', message: message('theirs', 'spirit', reply) },
    ]
    await route.fulfill({ contentType: 'text/event-stream', body: events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('') })
  })
}

test('one reply can be several texts, one after the other', async ({ page }) => {
  await meet(page, 'jonah')
  await expect(page.locator('[data-role=spirit]').first()).toBeVisible()
  await script(page, 'ha.\n\nok wait\n\nwhat kind of taco?')
  await say(page, 'Jonah', 'it is a taco')
  const streaming = page.getByTestId('streaming')
  await expect(streaming.locator('p').first()).toHaveText('ha.')
  await expect(streaming.getByLabel('Jonah is typing')).toBeVisible()
  await expect(streaming).not.toContainText('what kind of taco?')
  await expect(streaming).toHaveCount(0)
  const last = page.locator('[data-role=spirit]').last()
  await expect(last.locator('p')).toHaveText(['ha.', 'ok wait', 'what kind of taco?'])
  await expect(last.getByRole('button', { name: 'React or save' })).toHaveCount(1)
})

test('you can keep writing while they answer', async ({ page }) => {
  await meet(page, 'jonah')
  await expect(page.locator('[data-role=spirit]').first()).toBeVisible()
  const sent: string[] = []
  await page.route('**/api/chat', async (route) => {
    sent.push((route.request().postDataJSON() as { text: string }).text)
    await new Promise((resolve) => setTimeout(resolve, 400))
    await route.fallback()
  })
  const lines = ['it is a taco', 'no wait', 'a wrap']
  for (const line of lines) await say(page, 'Jonah', line)
  await expect(page.locator('[data-role=user] p')).toHaveText(lines)
  await expect.poll(() => sent).toEqual(lines)
  await replied(page)
  await page.reload()
  await expect(page.locator('[data-role=user] p')).toHaveText(lines)
  await expect(page.locator('[data-role]').last()).toHaveAttribute('data-role', 'spirit')
})

test('whoever wrote sits at the front of the café, and the others are on the card', async ({ page }) => {
  await enterBonded(page, '/inbox', ['walt', 'omar', 'juno', 'mika'])
  await page.route('**/api/inbox', async (route) => {
    const response = await route.fetch()
    const inbox = await response.json()
    // Mika was met last, so by date alone Walt would not have a table.
    await route.fulfill({ response, json: { ...inbox, rows: inbox.rows.map((row: { slug: string }) => (row.slug === 'walt' ? { ...row, status: 'new-chat', preview: 'Kettle is on.' } : { ...row, status: 'opened', preview: null })) } })
  })
  await page.reload()
  const front = page.getByRole('list', { name: 'At the front' })
  await expect(page.getByText('1 person waiting to hear from you')).toBeVisible()
  await expect(front.getByRole('link').first()).toContainText('Kettle is on.')
  await expect(front.getByRole('link')).toHaveCount(3)
  await expect(page.getByRole('heading', { name: 'Everyone else' })).toBeVisible()
  await expect(page.getByRole('main').getByRole('link')).toHaveCount(4)
  await front.getByRole('link', { name: /Walt/ }).click()
  await expect(page).toHaveURL('/inbox/walt')
})
