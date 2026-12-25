import { mkdirSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { preparePage } from './capture'
import { auditLargeText } from './large-text-audit'
import { LARGE_TEXT_SCREENS, answerWeather, openLargeTextScreen } from './large-text-screens'

// Text follows the font size a person sets in their browser or phone (all text sizes are
// in rem, tests/text-size.test.ts). Here that setting is doubled, and every main screen
// must still show all of its text and controls, from a small phone to a desktop.

const SHOTS = 'test-results/ui-harness/large-text'

// The browser's own setting (Settings > Appearance > Font size), not a style on the page:
// media queries in rem follow only the setting.
test.use({
  launchOptions: {
    args: ['--disable-gpu', '--force-color-profile=srgb', '--blink-settings=defaultFontSize=32'],
  },
})

test.beforeEach(({}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-light', 'sets its own widths')
})

for (const screen of LARGE_TEXT_SCREENS)
  test(`${screen.name} at 200%`, async ({ page }, testInfo) => {
    await preparePage(page, testInfo, answerWeather)
    mkdirSync(SHOTS, { recursive: true })
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 800 })
      if (width === 320) {
        await openLargeTextScreen(page, screen)
        expect(await page.evaluate(() => getComputedStyle(document.body).fontSize)).toBe('32px')
        await page.evaluate(() => document.fonts.ready)
      }
      const layer = page.locator('dialog[open], [role="dialog"], [role="menu"]').last()
      const root = (await layer.count()) ? layer : page.locator('body')
      await page.screenshot({
        path: `${SHOTS}/${screen.name}-${width}.png`,
        fullPage: true,
        animations: 'disabled',
      })
      expect.soft(await root.evaluate(auditLargeText), `${screen.name} at ${width} px`).toEqual([])
    }
  })
