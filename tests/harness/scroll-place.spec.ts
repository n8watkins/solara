import { expect, test, type Locator, type Page } from '@playwright/test'
import { startClock } from './clock'
import { HARNESS_MARKER, buildRawForecast } from './fixtures'

// Focus on the sticky header, which is always in view, leaves the page where it was being
// read, a menu taller than the window scrolls inside itself, and nothing moves away under a
// press while a place search shows its suggestions (ROADMAP item 63).

const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY))
const scrollTo = (page: Page, y: number) => page.evaluate(top => window.scrollTo(0, top), y)

/** Five places for "San", and a forecast for the one picked. A search waits for `ready`. */
async function answerSearches(page: Page, ready?: () => Promise<void>) {
  await page.route('https://api.open-meteo.com/**', route =>
    route.fulfill({ json: buildRawForecast() }),
  )
  await page.route('https://geocoding-api.open-meteo.com/**', async route => {
    const query = new URL(route.request().url()).searchParams.get('name')!
    await ready?.()
    const results = ['Diego', 'Francisco', 'Jose', 'Antonio', 'Bernardino'].map((name, i) => ({
      name: `San ${name}`,
      admin1: 'California',
      country: 'United States',
      country_code: 'US',
      latitude: 32 + i,
      longitude: -117 - i,
      timezone: 'America/Los_Angeles',
    }))
    await route.fulfill({ json: { results: results.filter(({ name }) => name.startsWith(query)) } })
  })
}

/** What the place search in `surface` offers. */
const suggestions = (surface: Locator) => surface.getByRole('listbox').getByRole('option')

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(
    !['mobile-light', 'desktop-light'].includes(testInfo.project.name),
    'one phone and one desktop',
  )
  await startClock(page)
  await page.goto('/harness/?screen=dashboard&tier=free')
  await expect(page.getByTestId(HARNESS_MARKER)).toBeVisible()
  await expect(page.locator('[data-hour]').first()).toBeVisible()
})

test('closing a header menu, or tabbing along the header, keeps the place on the page', async ({
  page,
}) => {
  const place = page.getByRole('button', { name: /Los Angeles/ }).first()
  await scrollTo(page, 600)
  await place.click()
  await expect(page.getByTestId('place-menu')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(place).toBeFocused()
  expect(await scrollY(page)).toBe(600)

  for (let i = 0; i < 4; i++) await page.keyboard.press('Tab')
  await expect(page.locator('main').locator(':focus')).toHaveCount(0)
  expect(await scrollY(page)).toBe(600)
})

/** Presses `key` and expects what it focuses, or the suggestion it highlights, to be in view. */
async function pressInView(page: Page, menu: Locator, key: string) {
  await page.keyboard.press(key)
  const cutOff = await menu.evaluate(panel => {
    const focused = document.activeElement!
    const option = document.getElementById(focused.getAttribute('aria-activedescendant') ?? '')
    if (!panel.contains(focused)) return 'the focus left the menu'
    const { top, bottom } = (option ?? focused).getBoundingClientRect()
    const box = panel.getBoundingClientRect()
    const seen = top >= box.top && bottom <= Math.min(box.bottom, window.innerHeight)
    return seen ? null : `${(option ?? focused).textContent} at ${top} to ${bottom}`
  })
  expect(cutOff, key).toBeNull()
}

test('a header menu taller than the window scrolls inside itself', async ({ page }) => {
  await answerSearches(page)
  // A laptop's window at 200 percent zoom. A phone held sideways is little taller.
  await page.setViewportSize({ width: 683, height: 320 })
  await scrollTo(page, 200)
  const banner = page.getByRole('banner')
  const places = page.getByTestId('place-menu')
  const menus = [
    [banner.getByTestId('header-place-name'), places],
    [
      banner.getByRole('button', { name: /^Profile/ }),
      page.getByRole('dialog', { name: 'Profiles' }),
    ],
  ] as const
  for (const [button, menu] of menus) {
    await button.click()
    await expect(menu).toBeVisible()
    expect(await menu.evaluate(el => el.scrollHeight - el.clientHeight)).toBeGreaterThan(20)
    const first = menu.locator('button').first()
    await first.focus()
    const stops = await menu.locator('button:enabled, input, a').count()
    for (let i = 1; i < stops; i++) await pressInView(page, menu, 'Tab')
    for (let i = 1; i < stops; i++) await pressInView(page, menu, 'Shift+Tab')
    await expect(first).toBeFocused()
    await page.keyboard.press('Escape')
  }

  await menus[0][0].click()
  await places.getByRole('combobox').fill('San')
  await expect(suggestions(places)).toHaveCount(5)
  // Closed, the list opens again at the suggestion an arrow key highlights.
  await page.keyboard.press('Escape')
  await expect(suggestions(places)).toHaveCount(0)
  await pressInView(page, places, 'ArrowUp')
  for (let i = 0; i < 5; i++) await pressInView(page, places, 'ArrowDown')
  expect(await scrollY(page)).toBe(200)

  // At its end the wheel moves the page, as it does over the header.
  await places.hover({ position: { x: 20, y: 20 } })
  await expect
    .poll(async () => {
      await page.mouse.wheel(0, 200)
      return scrollY(page)
    })
    .toBeGreaterThan(200)
})

test('the place menu shows all its suggestions, none cut off', async ({ page }) => {
  await answerSearches(page)
  await page.getByTestId('header-place-name').click()
  const menu = page.getByTestId('place-menu')
  await menu.getByRole('combobox').fill('San')
  await expect(suggestions(menu)).toHaveCount(5)
  for (const option of await suggestions(menu).all())
    await expect(option).toBeInViewport({ ratio: 0.99 })
})

/**
 * Presses `target` as a hand does, holding it a moment. The field loses its focus at once,
 * and whatever closes then, `target` must still be under the pointer to be clicked.
 */
async function pressAndHold(page: Page, target: Locator) {
  const before = (await target.boundingBox())!
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2)
  await page.mouse.down()
  await page.waitForTimeout(100)
  // A pressed button shrinks a little.
  expect(Math.abs((await target.boundingBox())!.y - before.y)).toBeLessThan(2)
  await page.mouse.up()
}

/** Reads on to the end of what `scroller` scrolls. */
async function readOn(page: Page, scroller: Locator) {
  const left = () =>
    scroller.evaluate(el => {
      el.scrollTo(0, el.scrollHeight)
      return el.scrollTop
    })
  // As tall a window as leaves a little of it to scroll.
  const width = page.viewportSize()!.width
  for (let height = 844; (await left()) < 40; height -= 20)
    await page.setViewportSize({ width, height })
}

/** Types "San" in `surface`, then reads on. */
async function searchAndReadOn(page: Page, surface: Locator, scroller: Locator) {
  await surface.getByRole('combobox', { name: /city/ }).fill('San')
  await expect(suggestions(surface)).toHaveCount(5)
  await readOn(page, scroller)
}

async function openLocationSettings(page: Page) {
  await page.goto('/harness/?screen=settings')
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await settings.getByRole('tab', { name: 'Location' }).click()
  return { settings, panel: settings.getByRole('tabpanel') }
}

/** The place fix of an event that has none, open. */
async function openPlaceFix(page: Page) {
  await page.goto('/harness/?screen=dashboard&events=sample')
  const event = page.getByRole('listitem', { name: 'Beach volleyball with the office' })
  await event.getByRole('button', { name: 'Set the place' }).click()
  return {
    event,
    field: event.getByRole('combobox', { name: /^Place for/ }),
    cancel: event.getByRole('button', { name: 'Cancel' }),
  }
}

test("an event's suggestions lie over the next event", async ({ page }) => {
  await answerSearches(page)
  const { event, field } = await openPlaceFix(page)
  // Older browsers make each container a layer of its own.
  await page.addStyleTag({ content: '.\\@container { contain: layout }' })
  await field.fill('San')
  await suggestions(event).filter({ hasText: 'San Bernardino' }).click()
  await expect(event.getByText('San Bernardino, California')).toBeVisible()
})

test('a press lands while the suggestions are open', async ({ page }) => {
  await answerSearches(page)
  const place = page.getByTestId('header-place-name')
  const menu = page.getByTestId('place-menu')
  await place.click()
  await searchAndReadOn(page, menu, menu)
  await pressAndHold(page, menu.getByRole('button', { name: 'Go', exact: true }))
  await expect(place).toHaveText('San Diego')

  const { settings, panel } = await openLocationSettings(page)
  await searchAndReadOn(page, settings, panel)
  await pressAndHold(page, settings.getByRole('button', { name: 'Go', exact: true }))
  await expect(panel.getByText('San Diego, California')).toBeVisible()

  const { event, field, cancel } = await openPlaceFix(page)
  await field.fill('San')
  await expect(suggestions(event)).toHaveCount(5)
  await cancel.scrollIntoViewIfNeeded()
  await pressAndHold(page, cancel)
  await expect(field).toHaveCount(0)
  await expect(event.getByText('Using Los Angeles, California')).toBeVisible()
})

test('a press on "Go" lands while a message says to', async ({ page }) => {
  await page.route('https://geocoding-api.open-meteo.com/**', route =>
    route.fulfill({ status: 503 }),
  )
  const { settings, panel } = await openLocationSettings(page)
  // With enlarged text the message is taller than what follows the field.
  await page.addStyleTag({ content: 'html { font-size: 200% }' })
  await settings.getByRole('combobox', { name: /city/ }).fill('Rome')
  await expect(settings.getByText(/Press Go to search/)).toBeVisible()
  await readOn(page, panel)
  await pressAndHold(page, settings.getByRole('button', { name: 'Go', exact: true }))
  await expect(settings.getByText('Search is unavailable. Try again.')).toBeVisible()
})

/**
 * Taps `target` with a finger that is still down when the answer to the last search arrives:
 * the click goes to whatever is under it at the end.
 */
async function tapAsAnswerArrives(page: Page, target: Locator, answer: () => void) {
  const box = (await target.boundingBox())!
  const finger = await page.context().newCDPSession(page)
  await finger.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
  })
  const response = page.waitForResponse(/geocoding-api/)
  answer()
  await (await response).finished()
  await page.waitForTimeout(100)
  await finger.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

/** Answers searches at once, until `hold` keeps back the next answer for `answer()`. */
async function holdableSearches(page: Page) {
  let ready = Promise.resolve()
  let answer = () => {}
  await answerSearches(page, () => ready)
  return {
    hold: () => {
      ready = new Promise(resolve => (answer = resolve))
      return page.waitForRequest(/geocoding-api/)
    },
    answer: () => answer(),
  }
}

test('a tap lands although the suggestions come over it', async ({ page, hasTouch }) => {
  test.skip(!hasTouch, 'a finger')
  const searches = await holdableSearches(page)
  const { event, field } = await openPlaceFix(page)
  await event.evaluate(el => el.scrollIntoView())
  await page.evaluate(() => window.scrollBy(0, -160))
  const asked = searches.hold()
  await field.fill('San')
  await asked
  const picnic = page.getByRole('listitem', { name: 'Balboa Park picnic' })
  const remove = picnic.getByRole('button', { name: 'Remove Balboa Park picnic' })
  await tapAsAnswerArrives(page, remove, searches.answer)
  await expect(picnic).toHaveCount(0)
  // It once picked San Diego for the event above.
  await expect(event.getByText('Using Los Angeles, California')).toBeVisible()
  await expect(field).toHaveValue('San')
})

test('"Go" stays where it is as the list gets shorter', async ({ page }) => {
  const searches = await holdableSearches(page)
  const pressGo = async (surface: Locator, scroller: Locator) => {
    await searchAndReadOn(page, surface, scroller)
    const asked = searches.hold()
    await surface.getByRole('combobox', { name: /city/ }).pressSequentially(' D')
    await asked
    await scroller.evaluate(el => el.scrollTo(0, el.scrollHeight))
    const go = surface.getByRole('button', { name: 'Go', exact: true })
    const { y } = (await go.boundingBox())!
    searches.answer()
    await expect(suggestions(surface)).toHaveCount(1)
    // What came in its place could be "Remove" of a saved place.
    expect((await go.boundingBox())!.y).toBeCloseTo(y, 0)
    await pressAndHold(page, go)
  }
  const place = page.getByTestId('header-place-name')
  const menu = page.getByTestId('place-menu')
  await place.click()
  await pressGo(menu, menu)
  await expect(place).toHaveText('San Diego')

  const { settings, panel } = await openLocationSettings(page)
  await pressGo(settings, panel)
  await expect(panel.getByText('San Diego, California')).toBeVisible()
})

test('a dialog opened from a header menu scrolls as it does elsewhere', async ({ page }) => {
  await page
    .getByRole('banner')
    .getByRole('button', { name: /^Profile/ })
    .click()
  await page
    .getByRole('dialog', { name: 'Profiles' })
    .getByRole('button', { name: /waitlist|Pro/ })
    .first()
    .click()
  const plans = page.getByRole('dialog', { name: 'Solara Pro' })
  await expect(plans).toBeVisible()
  // The header's own controls make room for it when they are scrolled to; these must not.
  const margins = await plans
    .locator('*')
    .evaluateAll(all => [...new Set(all.map(el => getComputedStyle(el).scrollMarginTop))])
  expect(margins).toEqual(['0px'])
})
