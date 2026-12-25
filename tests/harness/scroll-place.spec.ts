import { expect, test, type Locator, type Page } from '@playwright/test'
import { startClock } from './clock'
import { HARNESS_MARKER } from './fixtures'

// Focus on the sticky header, which is always in view, leaves the page where it was being
// read, a menu taller than the window scrolls inside itself, and nothing moves away under a
// press while a place search shows its suggestions (ROADMAP item 63).

const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY))
const scrollTo = (page: Page, y: number) => page.evaluate(top => window.scrollTo(0, top), y)

/** Five places for any search. */
const answerSearches = (page: Page) =>
  page.route('https://geocoding-api.open-meteo.com/**', route =>
    route.fulfill({
      json: {
        results: ['Diego', 'Francisco', 'Jose', 'Antonio', 'Bernardino'].map((name, i) => ({
          name: `San ${name}`,
          admin1: 'California',
          country: 'United States',
          country_code: 'US',
          latitude: 32 + i,
          longitude: -117 - i,
          timezone: 'America/Los_Angeles',
        })),
      },
    }),
  )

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
  await expect(places.getByRole('option')).toHaveCount(5)
  // Closed, the list opens again at the suggestion an arrow key highlights.
  await page.keyboard.press('Escape')
  await expect(places.getByRole('option')).toHaveCount(0)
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
  const options = menu.getByRole('option')
  await expect(options).toHaveCount(5)
  for (const option of await options.all()) await expect(option).toBeInViewport({ ratio: 0.99 })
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

test('a press lands while the suggestions are open', async ({ page }) => {
  await answerSearches(page)
  /** Types in `surface`, then reads on to the end of what `scroller` scrolls. */
  const search = async (surface: Locator, scroller: Locator) => {
    await surface.getByRole('combobox', { name: /city|Place for/ }).fill('San')
    await expect(surface.getByRole('option')).toHaveCount(5)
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

  const place = page.getByTestId('header-place-name')
  const menu = page.getByTestId('place-menu')
  await place.click()
  await search(menu, menu)
  await pressAndHold(page, menu.getByRole('button', { name: 'Go', exact: true }))
  await expect(place).toHaveText('San Diego')

  await page.goto('/harness/?screen=settings')
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await settings.getByRole('tab', { name: 'Location' }).click()
  const panel = settings.getByRole('tabpanel')
  await search(settings, panel)
  await pressAndHold(page, settings.getByRole('button', { name: 'Go', exact: true }))
  await expect(panel.getByText('San Diego, California')).toBeVisible()

  await page.goto('/harness/?screen=dashboard&events=sample')
  const event = page.getByRole('listitem', { name: 'Beach volleyball with the office' })
  await event.getByRole('button', { name: 'Set the place' }).click()
  const field = event.getByRole('combobox', { name: /^Place for/ })
  await field.fill('San')
  await expect(event.getByRole('option')).toHaveCount(5)
  const cancel = event.getByRole('button', { name: 'Cancel' })
  await cancel.scrollIntoViewIfNeeded()
  await pressAndHold(page, cancel)
  await expect(field).toHaveCount(0)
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
