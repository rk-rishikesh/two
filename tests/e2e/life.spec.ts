/** What the residents do by themselves, as it shows. Writing it has its own tests, in tests/integration/life.test.ts. */
import type { Page } from '@playwright/test'
import type { TownDto } from '@/lib/types'
import { enter, expect, test } from './fixtures'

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
    paper: {
      day: '2026-12-25',
      headline: 'Torch Goes Dark',
      lead: 'A good torch is missing. Two people were seen looking.',
      items: [{ title: 'Search in the park', text: 'It was not under the bench.', scene: SCENE }],
      question: { ask: 'Juno lost Walt’s torch and has not said how. What does Juno do tonight?', choices: ['Tell Walt the whole story', 'Buy one just like it'], about: ['juno', 'walt'], open: true, mine: null, shares: null, decided: null, sceneId: null },
    },
    ties: [{ who: ['juno', 'walt'], warmth: -1, note: 'Walt is being very polite to Juno.' }],
    tables: [],
    plots: [],
    couples: [],
    news: [],
  }
  await page.route('**/api/town', async (route) => {
    if (route.request().method() === 'POST') Object.assign(state.paper!.question, { mine: route.request().postDataJSON().choice, shares: [75, 25] })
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

test('the paper waits on the doorstep, and has you decide something', async ({ page }) => {
  const state = await town(page)
  await enter(page, '/')
  await expect(page.getByRole('button', { name: 'Today’s paper, not read yet' })).toBeVisible()
  await page.getByRole('button', { name: 'Today’s paper, not read yet' }).click()
  const paper = page.getByRole('dialog', { name: 'The Last Stop' })
  await expect(paper.getByRole('heading', { name: 'Torch Goes Dark' })).toBeVisible()
  await expect(paper).not.toContainText('75%')
  await paper.getByRole('button', { name: 'Tell Walt the whole story' }).click()
  await expect(paper).toContainText('75%')
  await expect(paper.getByRole('button', { name: /Tell Walt/ })).toHaveAttribute('aria-pressed', 'true')
  await paper.getByRole('button', { name: 'Hear what was said' }).click()
  await expect(page.getByRole('dialog', { name: /^Overheard/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await paper.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('button', { name: 'Today’s paper', exact: true })).toBeVisible()

  // The evening: it has been settled, which is news again.
  Object.assign(state.paper!.question, { open: false, decided: 0, sceneId: SCENE })
  await page.reload()
  await page.getByRole('button', { name: 'Today’s paper, not read yet' }).click()
  await expect(paper).toContainText('The town decided')
  await paper.getByRole('button', { name: 'See how it went' }).click()
  await page.getByRole('dialog', { name: /^Overheard/ }).getByRole('button', { name: 'Next' }).click()
  await page.getByRole('dialog', { name: /^Overheard/ }).getByRole('button', { name: 'Next' }).click()
  await expect(page.getByRole('dialog', { name: /^Overheard/ })).toContainText('Juno admitted to losing')
})

test('Channel Six reads the news, and lets you ask about it', async ({ page }) => {
  const state = await town(page)
  const plain = { scene: null, cast: [], place: null, voice: null }
  const story = { title: 'Torch Hunt Widens', scene: SCENE, cast: ['walt', 'juno'], place: 'park' as const, voice: null }
  state.paper = null
  state.scenes = [{ ...state.scenes[0], hour: 18 }]
  state.news = [
    { id: '2026-12-25-18', day: '2026-12-25', hour: 18, parts: [
      { kind: 'hello', who: 'omar', title: 'The six o’clock news', text: 'Good evening, town. It is dark, and so is the torch.', ...plain },
      { kind: 'story', who: 'omar', text: 'Walt has lost a torch. Juno knows more.', ...story },
      { kind: 'quote', who: 'juno', text: 'I said I had seen it.', ...story },
      { kind: 'weather', who: 'ash', title: 'The weather, with Ash', text: 'One cloud.', ...plain },
      { kind: 'bye', who: 'omar', title: 'That was the news', text: 'Good night.', ...plain },
    ] },
    { id: '2026-12-25-13', day: '2026-12-25', hour: 13, parts: [{ kind: 'story', who: 'omar', text: 'It was here this morning.', ...story, title: 'Torch Last Seen' }] },
  ]
  await enter(page, '/')
  await page.getByRole('button', { name: 'Channel Six, not watched yet' }).click()
  const tv = page.getByRole('dialog', { name: 'Channel Six' })
  await expect(tv.getByRole('heading', { name: 'The six o’clock news' })).toBeVisible()
  await tv.getByRole('button', { name: 'Pause' }).click()
  await expect(tv.getByTestId('news-caption')).toHaveText('Good evening, town.')
  await page.keyboard.press('ArrowRight')
  await expect(tv.getByRole('heading', { name: 'Torch Hunt Widens' })).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(tv.getByTestId('news-caption')).toHaveText('“I said I had seen it.”')
  await tv.getByRole('button', { name: 'Hear the whole thing' }).click()
  await expect(page.getByRole('dialog', { name: /^Overheard/ })).toBeVisible()
  await page.keyboard.press('Escape')
  // Nothing moved on while they were reading.
  await expect(tv.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
  for (let step = 0; step < 3; step++) await page.keyboard.press('ArrowRight')
  await expect(tv.getByRole('heading', { name: 'That was the news' })).toBeVisible()
  await tv.getByRole('button', { name: /Torch Last Seen/ }).click()
  await expect(tv.getByTestId('news-caption')).toHaveText('It was here this morning.')
  // Left alone, it plays to the end by itself.
  await expect(tv.getByRole('button', { name: 'Ask Omar about it' })).toBeVisible({ timeout: 10_000 })
  await tv.getByRole('button', { name: 'Ask Omar about it' }).click()
  await expect(page.getByRole('dialog', { name: 'You’ve met Omar' })).toBeVisible()
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Channel Six', exact: true })).toBeVisible()
})

test.describe('joining in', () => {
  test.use({ expectedErrors: [/status of 409.*api\/table/] })

  test('you can sit down with them, and get up again', async ({ page }) => {
    const state = await town(page)
    state.paper = null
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
    await enter(page, '/')
    await page.getByRole('button', { name: 'Today’s paper, not read yet' }).click()
    const paper = page.getByRole('dialog', { name: 'The Last Stop' })
    await expect(paper.getByRole('button', { name: 'Go', exact: true })).toBeVisible()
    const there = paper.getByRole('button', { name: 'I’ll be there' })
    await there.click()
    await expect(there).toHaveAttribute('aria-pressed', 'true')
    await page.clock.setFixedTime(new Date('2026-12-25T23:20:00'))
    await page.reload()
    await expect(page.getByTestId('plan-card')).toContainText('Bee and Jonah are expecting you.')
    await page.getByTestId('plan-card').getByRole('button', { name: 'Go' }).click()
    await expect(page.getByRole('dialog')).toContainText('You just missed them.')
  })
})

test('a storyline can be followed from the map, and voted on', async ({ page }) => {
  const state = await town(page)
  const chapter = { ...state.scenes[0], plot: 's' }
  state.scenes = [chapter]
  state.plots = [
    { id: 's', kind: 'feud', title: 'The Good Torch', premise: 'Walt wants his torch back. Juno would rather not say.', who: ['walt', 'juno'], chapters: [chapter], next: { plan: 'n', day: '2026-12-25', part: 'night', place: 'dome' }, voting: true, outcome: null },
    { id: 'o', kind: 'wedding', title: 'Two Yeses', premise: 'Bee and Omar are getting married.', who: ['bee', 'omar'], chapters: [{ ...chapter, id: '00000000-0000-4000-8000-000000000002', plot: 'o', who: ['bee', 'omar'], happened: 'Omar forgot the rings.' }], next: null, voting: false, outcome: 'Bee and Omar got married in the park, without rings.' },
  ]
  state.couples = [{ who: ['bee', 'omar'], state: 'married' }]
  state.paper!.question.plot = 's'
  await enter(page, '/')
  await page.getByRole('button', { name: 'Storylines, something new happened' }).click()
  const plots = page.getByRole('dialog', { name: 'Storylines' })
  const torch = plots.getByRole('article', { name: 'The Good Torch' })
  await expect(torch).toContainText('Tonight, The Dome')
  await expect(plots.getByRole('article', { name: 'Two Yeses' })).toContainText('got married in the park')
  await expect(plots).toContainText('Married')
  await torch.getByRole('button', { name: /Juno admitted to losing/ }).click()
  await expect(page.getByRole('dialog', { name: /^Overheard/ })).toContainText('Part 1')
  await page.keyboard.press('Escape')
  await torch.getByRole('button', { name: 'Decide how it ends' }).click()
  await expect(page.getByRole('dialog', { name: 'The Last Stop' }).getByRole('button', { name: 'Read the story behind today’s vote' })).toBeVisible()
  await page.keyboard.press('Escape')
  await plots.getByRole('button', { name: 'Close' }).click()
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
