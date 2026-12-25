import { expect, test, type Locator, type Page } from '@playwright/test'
import { startClock } from './clock'
import { HARNESS_MARKER } from './fixtures'

// Focus on the sticky header, which is always in view, leaves the page where it was being
// read, and a menu taller than the window scrolls inside itself (ROADMAP item 63).

const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY))
const scrollTo = (page: Page, y: number) => page.evaluate(top => window.scrollTo(0, top), y)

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
  await page.route('https://geocoding-api.open-meteo.com/**', route =>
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
  for (let i = 0; i < 5; i++) await pressInView(page, places, 'ArrowDown')
  expect(await scrollY(page)).toBe(200)
})
