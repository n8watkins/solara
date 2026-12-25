import { expect, test, type Page } from '@playwright/test'
import { startClock } from './clock'
import { HARNESS_MARKER } from './fixtures'

// Where the page is scrolled to (ROADMAP item 62): a view opens at its top, and focus on the
// sticky header, which is always in view, leaves the page where it was being read.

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

test('the calendar and the dashboard open at their top', async ({ page }) => {
  const calendar = page.getByRole('button', { name: 'Calendar', exact: true })
  await scrollTo(page, 600)
  await calendar.click()
  await expect(calendar).toHaveAttribute('aria-current', 'page')
  await expect.poll(() => scrollY(page)).toBe(0)
  await expect(calendar).toBeFocused()

  await scrollTo(page, 200)
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click()
  await expect(page.locator('[data-hour]').first()).toBeVisible()
  await expect.poll(() => scrollY(page)).toBe(0)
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
