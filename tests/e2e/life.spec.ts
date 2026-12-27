/** What the residents do by themselves, as it shows. Writing it has its own tests, in tests/integration/life.test.ts. */
import type { Page } from '@playwright/test'
import type { FeedDto, PostDto, ThreadPageDto, TownDto } from '@/lib/types'
import { enter, expect, tab, test } from './fixtures'

/** Where the cast has a tab of its own. */
const isPhone = (page: Page) => page.viewportSize()!.width < 1024
const SCENE = '00000000-0000-4000-8000-000000000001'

/** Friday evening. Walt and Juno have been sent to the park, and are talking. */
async function town(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-25T20:15:00'))
  const state: TownDto = {
    lives: true,
    day: '2026-12-25',
    plans: [{ id: 'p', day: '2026-12-25', part: 'evening', place: 'park', who: ['walt', 'juno'], what: 'looking for a lost torch' }],
    scenes: [
      { id: SCENE, day: '2026-12-25', hour: 20, place: 'park', who: ['walt', 'juno'], lines: [{ who: 'walt', text: 'You said you had it.' }, { who: 'juno', text: 'I said I had seen it.' }], happened: 'Juno admitted to losing Walt’s good torch.' },
    ],
    twist: { day: '2026-12-25', title: 'The Torch Trial', brief: 'Juno. You lost Walt’s good torch. Tonight at seven you make it right.', ask: 'What does Juno have to do?', choices: ['Tell Walt the whole story', 'Buy one just like it'], about: ['juno', 'walt'], open: true, mine: null, shares: null, decided: null, sceneId: null, plot: null },
    news: { posts: 100, answers: 0 },
    ties: [{ who: ['juno', 'walt'], warmth: -1, note: 'Walt is being very polite to Juno.' }],
    tables: [],
    plots: [],
    couples: [],
  }
  await page.route('**/api/town', async (route) => {
    if (route.request().method() === 'POST') Object.assign(state.twist!, { mine: route.request().postDataJSON().choice, shares: [75, 25] })
    await route.fulfill({ json: state })
  })
  return state
}

test('two residents talk on the map, and you can ask about it', async ({ page }) => {
  await town(page)
  await enter(page, '/')
  await expect(page.getByTestId('place-park')).toHaveAccessibleName(/[2-9] here/)
  const bubble = page.getByTestId('chatter-park')
  await expect(bubble).toContainText('You said you had it.')
  await bubble.evaluate((element: HTMLElement) => element.click())
  const sheet = page.getByRole('dialog', { name: /^Overheard at/ })
  await expect(sheet).toContainText('You said you had it.')
  await sheet.getByRole('button', { name: 'Next' }).click()
  await expect(sheet).toContainText('I said I had seen it.')
  await sheet.getByRole('button', { name: 'Next' }).click()
  await expect(sheet).toContainText('Juno admitted to losing')
  const said = page.waitForResponse('**/api/matches')
  await sheet.getByRole('button', { name: 'Ask Juno' }).click()
  await expect(page.getByRole('dialog', { name: 'You’ve met Juno' })).toBeVisible()
  await said
  await page.goto('/inbox/juno')
  await expect(page.getByText(/I heard you and Walt at/)).toBeVisible()
})

/** Murmur on that evening: the Conductor's challenge, and Juno explaining herself. */
async function murmur(page: Page) {
  const row = (id: string, extra: Partial<PostDto>): PostDto => ({ id: `00000000-0000-4000-8000-0000000000${id}`, kind: 'say', slug: null, handle: null, mine: false, text: '', at: 90, hearts: 0, loved: false, lovedBy: [], to: null, scene: null, plot: null, photo: null, day: null, replies: 0, latest: [], ...extra })
  const walt = row('a2', { slug: 'walt', text: 'You lost it, Juno. It was a good torch.', at: 95 })
  const juno = row('a1', { slug: 'juno', text: 'I did not lose the torch. The torch left.', hearts: 2, scene: SCENE, replies: 1, latest: [walt] })
  const feed: FeedDto = { at: 100, me: 'sleepy_gull_42', next: null, follows: [], loved: [{ slug: 'juno', hearts: 7 }, { slug: 'walt', hearts: 3 }], posts: [juno, row('a0', { kind: 'twist', text: 'Juno. You lost Walt’s good torch. Tonight at seven you make it right.', day: '2026-12-25', at: 20 })] }
  const thread: ThreadPageDto = { at: 100, me: feed.me, post: juno, replies: [walt] }
  await page.route(/\/api\/murmur\?/, (route) => {
    const query = new URL(route.request().url()).searchParams
    return route.fulfill({ json: { ...feed, posts: feed.posts.filter(({ slug }) => (query.has('following') ? slug !== null && feed.follows.includes(slug) : !query.has('who') || slug === query.get('who'))) } })
  })
  await page.route('**/api/murmur/follow', (route) => {
    const { slug, on } = route.request().postDataJSON()
    feed.follows = on ? [slug] : []
    return route.fulfill({ json: { ok: true } })
  })
  await page.route('**/api/murmur/*/heart', (route) => {
    Object.assign(juno, { loved: route.request().postDataJSON().on, hearts: 3 })
    return route.fulfill({ json: { ok: true } })
  })
  await page.route(`**/api/murmur/${juno.id}`, (route) => {
    if (route.request().method() === 'GET') return route.fulfill({ json: thread })
    const { text } = route.request().postDataJSON()
    if (text.includes('http')) return route.fulfill({ status: 422, json: { error: { code: 'unfit', message: 'No links, numbers or addresses here.' } } })
    const mine = row('a3', { handle: feed.me, mine: true, text, at: 100 })
    const sent = { ...thread, replies: [walt, mine] }
    // The answer takes a moment.
    thread.replies = [walt, mine, row('a4', { slug: 'juno', text: 'Finally, somebody on my side.', at: 100, to: mine.id })]
    return route.fulfill({ json: { id: mine.id, thread: sent } })
  })
  return feed
}
const timeline = (page: Page) => page.getByTestId('timeline')

test('the Conductor wants a vote, and it really happens', async ({ page }) => {
  const state = await town(page)
  await murmur(page)
  await enter(page, '/')
  const mark = page.getByRole('navigation', { name: 'Main' }).getByText('New posts')
  await expect(mark).toBeAttached()
  await tab(page, 'Murmur').click()
  // Waiting for a vote, it is on top although Juno said something later.
  const first = timeline(page).getByRole('article').first()
  await expect(first).toContainText('The Torch Trial')
  await expect(first).not.toContainText('75%')
  await first.getByRole('button', { name: 'Tell Walt the whole story' }).click()
  await expect(first).toContainText('75%')
  await expect(first.getByRole('button', { name: /Tell Walt/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(mark).toHaveCount(0)

  Object.assign(state.twist!, { open: false, decided: 0, sceneId: SCENE })
  await page.reload()
  await expect(timeline(page).getByRole('article').first()).toContainText('The torch left')
  await timeline(page).getByRole('button', { name: 'See how it went' }).click()
  const scene = page.getByRole('dialog', { name: /^Overheard/ })
  await scene.getByRole('button', { name: 'Next' }).click()
  await scene.getByRole('button', { name: 'Next' }).click()
  await expect(scene).toContainText('Juno admitted to losing')
})

test.describe('Murmur', () => {
  test.use({ expectedErrors: [/status of 422.*api\/murmur/] })

  test('you can take sides, and they answer you', async ({ page }) => {
    await town(page)
    await murmur(page)
    await enter(page, '/')
    await page.goto('/murmur')
    const post = timeline(page).getByRole('article', { name: /^Juno/ })
    await post.getByRole('button', { name: 'Heart, 2' }).click()
    await expect(post.getByRole('button', { name: 'Heart, 3' })).toHaveAttribute('aria-pressed', 'true')
    await post.getByRole('button', { name: 'Read the answers' }).click()
    const thread = page.getByRole('dialog', { name: 'Post by Juno' })
    await expect(thread).toContainText('It was a good torch.')
    await expect(thread).toContainText('Here you are sleepy_gull_42')
    const field = thread.getByRole('textbox', { name: 'Say something' })
    await field.fill('look at http://torch.example')
    await field.press('Enter')
    await expect(thread.getByRole('alert')).toContainText('No links')
    // Nothing is lost.
    await expect(field).toHaveValue('look at http://torch.example')
    await field.fill('The torch was old anyway.')
    await field.press('Enter')
    await expect(thread).toContainText('The torch was old anyway.')
    await expect(thread.getByRole('status')).toContainText('Somebody is typing')
    await expect(thread).toContainText('Finally, somebody on my side.')
    await expect(thread.getByRole('status')).toHaveCount(0)
    await expect(field).toHaveValue('')
  })

  test('you can follow somebody, and look up everything about them', async ({ page }) => {
    await town(page)
    await murmur(page)
    await enter(page, '/')
    await page.goto('/murmur')
    await timeline(page).getByRole('button', { name: 'About Juno' }).click()
    const juno = page.getByRole('dialog', { name: 'Juno' })
    await expect(juno).toContainText('the most of anybody')
    await expect(juno.getByRole('region', { name: 'With the others' })).toContainText('Walt is being very polite')
    await expect(juno.getByRole('region', { name: 'Lately' })).toContainText('The torch left')
    await juno.getByRole('button', { name: 'Follow' }).click()
    await expect(juno.getByRole('button', { name: 'Following' })).toHaveAttribute('aria-pressed', 'true')
    await juno.getByRole('button', { name: 'Close' }).click()
    await page.getByRole('tab', { name: 'Following' }).click()
    await expect(timeline(page).getByRole('article')).toHaveCount(1)
    await expect(timeline(page)).toContainText('The torch left')
  })
})

test.describe('joining in', () => {
  test.use({ expectedErrors: [/status of 409.*api\/table/] })

  test('you can sit down with them, and get up again', async ({ page }) => {
    const state = await town(page)
    state.twist = null
    let refuseOnce = true
    await page.route('**/api/table', (route) => route.fulfill({ json: { id: 't', place: 'park', who: ['walt', 'juno'], before: state.scenes[0].lines, fresh: true, choices: [], over: false, lines: [{ id: '1', who: 'walt', text: 'Sit. You look honest.' }, { id: '2', who: 'juno', text: 'They look cold.' }] } }))
    await page.route('**/api/table/t', async (route) => {
      if (refuseOnce) {
        refuseOnce = false
        return route.fulfill({ status: 409, json: { error: { code: 'no_answer', message: 'It got loud in here.' } } })
      }
      state.tables = [{ scene: SCENE, plan: 'p', went: true, open: true }]
      await route.fulfill({ json: { lines: [{ id: '3', who: null, text: route.request().postDataJSON().text }, { id: '4', who: 'juno', text: 'Finally, a witness.' }], place: 'park', choices: ['Shake on it'], over: false, allowance: { free: 29, paid: 0 }, closer: [] } })
    })
    await enter(page, '/')
    await page.getByTestId('chatter-park').evaluate((element: HTMLElement) => element.click())
    await page.getByRole('button', { name: 'Join them' }).click()
    const table = page.getByRole('dialog', { name: /^At / })
    await expect(table).toContainText('Sit. You look honest.')
    await table.getByRole('button', { name: 'Next' }).click()
    await expect(table).toContainText('They look cold.')
    await table.getByRole('button', { name: 'What was said' }).click()
    await expect(table).toContainText('You said you had it.')
    await table.getByRole('button', { name: 'What was said' }).click()
    await table.getByRole('button', { name: 'I’m with Walt on this' }).click()
    await expect(table.getByRole('alert')).toContainText('It got loud in here.')
    await table.getByRole('button', { name: 'Try again' }).click()
    await expect(table.getByText('Finally, a witness.')).toBeVisible({ timeout: 10_000 })
    await expect(table.getByRole('button', { name: 'Shake on it' })).toBeVisible()
    await table.getByRole('button', { name: 'Leave' }).click()
    await expect(table).toContainText('will remember this')
    await table.getByRole('button', { name: 'Back to town' }).last().click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.getByTestId('chatter-park').evaluate((element: HTMLElement) => element.click())
    await expect(page.getByRole('button', { name: 'Go back to them' })).toBeVisible()
  })

  test('you can say you will come to something, and they expect you', async ({ page }) => {
    const state = await town(page)
    state.scenes = []
    state.plans.push({ id: 'q', day: '2026-12-25', part: 'night', place: 'shop', who: ['bee', 'jonah'], what: 'counting the soup' })
    await page.route('**/api/table/going', async (route) => {
      const { plan, going } = route.request().postDataJSON()
      state.tables = going ? [{ scene: null, plan, went: false, open: false }] : []
      await route.fulfill({ json: state })
    })
    await page.route('**/api/table', (route) => route.fulfill({ status: 409, json: { error: { code: 'moved_on', message: 'They’ve moved on. You just missed them.' } } }))
    await murmur(page)
    await enter(page, '/')
    await page.goto('/murmur')
    if (isPhone(page)) await page.getByRole('tab', { name: 'The cast' }).click()
    const later = page.getByRole('region', { name: 'Be there' }).filter({ visible: true })
    await expect(later.getByRole('button', { name: 'Go', exact: true })).toBeVisible()
    const there = later.getByRole('button', { name: 'I’ll be there' })
    await there.click()
    await expect(there).toHaveAttribute('aria-pressed', 'true')
    await page.clock.setFixedTime(new Date('2026-12-25T23:20:00'))
    await page.goto('/')
    await expect(page.getByTestId('plan-card')).toContainText('Bee and Jonah are expecting you.')
    await page.getByTestId('plan-card').getByRole('button', { name: 'Go' }).click()
    await expect(page.getByRole('dialog')).toContainText('You just missed them.')
  })
})

test('a storyline can be followed for days, and its end voted on', async ({ page }) => {
  const state = await town(page)
  const chapter = { ...state.scenes[0], plot: 's' }
  state.scenes = [chapter]
  state.plots = [
    { id: 's', kind: 'feud', title: 'The Good Torch', premise: 'Walt wants his torch back. Juno would rather not say.', who: ['walt', 'juno'], chapters: [chapter], next: { plan: 'n', day: '2026-12-25', part: 'night', place: 'dome' }, voting: true, outcome: null },
    { id: 'o', kind: 'wedding', title: 'Two Yeses', premise: 'Bee and Omar are getting married.', who: ['bee', 'omar'], chapters: [{ ...chapter, id: '00000000-0000-4000-8000-000000000002', plot: 'o', who: ['bee', 'omar'], happened: 'Omar forgot the rings.' }], next: null, voting: false, outcome: 'Bee and Omar got married in the park, without rings.' },
  ]
  state.couples = [{ who: ['bee', 'omar'], state: 'married' }]
  state.twist!.plot = 's'
  await murmur(page)
  await enter(page, '/')
  await page.goto('/murmur')
  if (isPhone(page)) await page.getByRole('tab', { name: 'The cast' }).click()
  const stories = page.getByRole('region', { name: 'Going on for days' }).filter({ visible: true })
  await expect(stories).toContainText('You decide the end today')
  await stories.getByRole('button', { name: /Two Yeses/ }).click()
  await expect(page.getByRole('article', { name: 'Two Yeses' })).toContainText('got married in the park')
  await page.keyboard.press('Escape')
  await stories.getByRole('button', { name: /The Good Torch/ }).click()
  const torch = page.getByRole('article', { name: 'The Good Torch' })
  await expect(torch).toContainText('Tonight, The Dome')
  await torch.getByRole('button', { name: /Juno admitted to losing/ }).click()
  await expect(page.getByRole('dialog', { name: /^Overheard/ })).toContainText('Part 1')
  // From a chapter back to its story: the same one, not a second one on top.
  await page.getByRole('button', { name: /The Good Torch.*Part 1/ }).click()
  await expect(page.getByRole('dialog')).toHaveCount(1)
  await torch.getByRole('button', { name: 'Decide how it ends' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page).toHaveURL(/murmur/)
  await page.goto('/')
  await page.getByTestId('pin-bee').evaluate((element: HTMLElement) => element.click())
  await expect(page.getByTestId('peek-card')).toContainText('Married to Omar')
})

test('going along with someone leaves the chat for a scene', async ({ page }) => {
  await enter(page, '/')
  await page.request.post('/api/matches', { data: { slug: 'walt' } })
  await page.goto('/inbox/walt')
  await page.getByRole('textbox', { name: 'Message Walt' }).fill('can i come with you?')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await page.getByRole('button', { name: 'Go with Walt' }).click()
  const scene = page.getByRole('dialog', { name: /^At / })
  await expect(scene).toContainText('here we are')
  // One moment, nothing to pick from, and back to talking.
  await expect(scene.getByRole('list', { name: 'What do you do?' })).toBeHidden()
  await scene.getByRole('button', { name: 'Keep talking' }).click()
  await expect(scene).toBeHidden()
  await expect(page.getByText('Okay, here we are. What do you want to do?')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Go with Walt' })).toBeHidden()
  await expect(page.getByRole('button', { name: 'Meet up' })).toBeVisible()
})
