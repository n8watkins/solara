import { expect, test, type Locator, type Page } from '@playwright/test'
import { HARNESS_DATE, startClock } from './clock'
import { buildRawForecast, buildUser, HARNESS_MARKER } from './fixtures'
import { vitaminDLogKey } from '@/lib/vitamin-d-owner'

// Forced colors (Windows high contrast) replace fills, border colors and shadows, which is how
// most of Solara shows what is chosen (ROADMAP item 63). app/globals.css draws a frame over a
// chosen control instead, and a bar under a chosen tab. These checks hold that every kind of
// choice has its mark, that a mark never moves or resizes anything, and that keyboard focus
// still shows on top of it. Phone in the light palette, desktop in the dark one.

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(
    !['mobile-light', 'desktop-dark'].includes(testInfo.project.name),
    'one phone and one desktop, one palette each',
  )
  await page.emulateMedia({ forcedColors: 'active' })
  await startClock(page)
})

async function open(page: Page, query: string) {
  await page.goto(`/harness/?${query}`)
  await expect(page.getByTestId(HARNESS_MARKER)).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

/** Whether the frame or bar of a chosen control is drawn over it. */
const marked = (control: Locator) =>
  control.evaluate(el => {
    const mark = getComputedStyle(el, '::after')
    return mark.content !== 'none' && parseFloat(mark.borderBottomWidth) >= 3
  })

/** The size of a control and where its text starts in it. */
const layout = (control: Locator) =>
  control.evaluate(el => {
    const box = el.getBoundingClientRect()
    const range = document.createRange()
    range.selectNodeContents(el)
    const text = range.getBoundingClientRect()
    return [box.width, box.height, text.x - box.x, text.y - box.y]
  })

/** Does `act` and checks that `control` and its text stay (bold text may take half a pixel). */
async function keepsLayout(control: Locator, act: () => Promise<void>) {
  const before = await layout(control)
  await act()
  const after = await layout(control)
  for (const [i, value] of after.entries()) expect(Math.abs(value - before[i]!)).toBeLessThan(1)
}

/** Choosing `control` marks it, and unmarks `rival` (the one chosen until then), if any. */
async function expectChoiceShows(control: Locator, rival?: Locator) {
  expect(await marked(control)).toBe(false)
  if (rival) expect(await marked(rival)).toBe(true)
  await keepsLayout(control, async () => {
    await control.click()
    await expect.poll(() => marked(control)).toBe(true)
  })
  if (rival) expect(await marked(rival)).toBe(false)
}

const color = (el: Locator, property: 'backgroundColor' | 'borderBottomColor' | 'fill') =>
  el.evaluate((node, name) => getComputedStyle(node)[name], property)

/** The colors of the page and its text, which forced colors choose. */
async function canvas(page: Page) {
  const body = page.locator('body')
  return {
    page: await color(body, 'backgroundColor'),
    text: await body.evaluate(el => getComputedStyle(el).color),
  }
}

test('the day, the hour and the timer’s mode show', async ({ page }) => {
  await open(page, 'screen=dashboard')
  const days = page.getByTestId('day-picker')
  const today = days.getByRole('button', { name: 'Today' })
  const tomorrow = days.getByRole('button', { name: 'Tomorrow' })
  await expect(today).toHaveAttribute('aria-current', 'true')
  await expectChoiceShows(tomorrow, today)
  await expect(tomorrow).toHaveAttribute('aria-current', 'true')
  await expect(today).not.toHaveAttribute('aria-current')
  await today.click()

  const hour = (h: number) => page.locator(`button[data-hour="${h}"]`)
  await expectChoiceShows(hour(13))
  await expectChoiceShows(hour(14), hour(13))

  await page.getByRole('button', { name: 'Start', exact: true }).click()
  await expectChoiceShows(page.getByRole('button', { name: 'Swimming or sweating' }))

  const moreDays = page.getByRole('button', { name: 'More days', exact: true })
  const listed = (name: string) => page.getByRole('dialog').getByRole('button', { name })
  await moreDays.click()
  await expect(listed('Today')).toHaveAttribute('aria-current', 'true')
  expect(await marked(listed('Today'))).toBe(true)
  expect(await marked(listed('Tomorrow'))).toBe(false)
  await listed('Tomorrow').click()
  await moreDays.click()
  expect(await marked(listed('Tomorrow'))).toBe(true)
  expect(await marked(listed('Today'))).toBe(false)
})

test('the current hour shows once its reading is too old to say "Now"', async ({ page }) => {
  let online = true
  await page.route('https://api.open-meteo.com/**', route =>
    online ? route.fulfill({ json: buildRawForecast() }) : route.abort(),
  )
  await open(page, 'screen=dashboard&data=live')
  const hour = (h: number) => page.locator(`button[data-hour="${h}"]`)
  await expect(hour(10)).toContainText('Now')
  online = false
  await page.clock.fastForward('02:15:00')
  await expect(hour(12)).toContainText('current hour')
  const line = (h: number) => hour(h).evaluate(el => getComputedStyle(el).textDecorationLine)
  expect(await line(12)).toBe('underline')
  expect(await line(13)).toBe('none')
})

test('the skin in the sun of a vitamin D session shows, and so do the chart’s bars', async ({
  page,
}) => {
  const entry = {
    id: 'today-run',
    date: HARNESS_DATE,
    start: '08:00',
    minutes: 45,
    exposure: 'arms-legs',
    sunscreen: false,
    skinType: 'fair',
    uvSource: 'forecast',
    uv: [{ minutes: 45, uv: 2.4 }],
  }
  await page.addInitScript(({ key, log }) => localStorage.setItem(key, log), {
    key: vitaminDLogKey(buildUser().uid),
    log: JSON.stringify({ version: 1, entries: [entry] }),
  })
  await open(page, 'screen=dashboard')
  await page.getByRole('button', { name: /Vitamin D log/ }).click()

  const bar = page.getByTestId('vitd-week-chart').locator('[style*="height"]').last()
  await expect(bar).toBeVisible()
  expect(await color(bar, 'backgroundColor')).not.toBe((await canvas(page)).page)

  await page.getByRole('button', { name: 'Add a session' }).click()
  const card = (name: string) =>
    page.locator('label').filter({ has: page.getByRole('radio', { name }) })
  await expectChoiceShows(card('Swimwear'), card('Arms and legs'))
})

test('the chosen settings tab shows, and so does keyboard focus on it', async ({ page }) => {
  await open(page, 'screen=settings&tab=general')
  const sun = page.getByRole('tab', { name: 'Sun profile' })
  const alerts = page.getByRole('tab', { name: 'Alerts' })
  await expectChoiceShows(alerts, sun)

  const outline = (tab: Locator) => tab.evaluate(el => getComputedStyle(el).outlineStyle)
  expect(await outline(alerts)).toBe('none')
  // The arrow keys choose as they move, so the focused tab is always the chosen one.
  await page.keyboard.press('ArrowLeft')
  await expect(sun).toBeFocused()
  expect(await marked(sun)).toBe(true)
  expect(await outline(sun)).toBe('solid')

  await page.getByRole('tab', { name: 'Display' }).click()
  const theme = (name: string) => page.locator('.segmented-option', { hasText: name })
  await theme('Light').click()
  await expectChoiceShows(theme('Dark'), theme('Light'))
})

test('a preset category that starts expanded is on, not chosen', async ({ page }) => {
  await open(page, 'screen=settings&tab=activities')
  const water = page.getByRole('switch', { name: /Water sports/ })
  await expect(water).toBeChecked()
  expect(await marked(water)).toBe(false)
  await keepsLayout(water, async () => {
    await water.click()
    await expect(water).not.toBeChecked()
  })
})

test('the open view and the calendar’s windows show', async ({ page }) => {
  await open(page, 'screen=calendar&scheduled=synced')
  const { page: background } = await canvas(page)
  const line = (name: string) =>
    color(page.getByRole('button', { name, exact: true }), 'borderBottomColor')
  expect(await line('Dashboard')).toBe(background)
  expect(await line('Calendar')).not.toBe(background)

  const edge = (block: Locator) =>
    block.evaluate(el => {
      const { borderTopStyle, borderTopWidth } = getComputedStyle(el)
      return borderTopStyle === 'solid' ? borderTopWidth : 'none'
    })
  const chip = page.getByTestId('calendar-chip').first()
  const scheduled = page.getByTestId('calendar-scheduled').first()
  expect(await edge(chip)).toBe('1px')
  expect(await edge(scheduled)).toBe('1px')
  await expectChoiceShows(scheduled)
  await page.keyboard.press('Escape')
  await expectChoiceShows(chip)
  expect(await color(page.getByTestId('calendar-now'), 'backgroundColor')).not.toBe(background)

  await expectChoiceShows(
    page.getByRole('button', { name: 'Evening' }),
    page.getByRole('button', { name: 'Full day' }),
  )
})

test('the sun path’s labels keep the text color when the app’s theme is the opposite one', async ({
  page,
}, testInfo) => {
  await page.addInitScript(
    theme => localStorage.setItem('solara_theme', theme),
    testInfo.project.use.colorScheme === 'dark' ? 'light' : 'dark',
  )
  await open(page, 'screen=dashboard')
  const label = page.getByTestId('sun-arc-peak-label')
  await expect(label).toBeAttached()
  const { text } = await canvas(page)
  expect(await color(label, 'fill')).toBe(text)
  expect(await color(label.locator('tspan').first(), 'fill')).toBe(text)
})
