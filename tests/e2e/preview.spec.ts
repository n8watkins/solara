import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { HARNESS_NOW_MS, startClock } from '../harness/clock'
import { buildRawForecast } from '../harness/fixtures'
import { recordScripts } from './on-demand-modules'

// The unlisted design preview (ROADMAP item 61, lib/preview-switch.ts): a direct answer at
// the top of the dashboard and a shorter setup, at /app/?preview=dashboard and
// /app/?preview=setup. It must never touch what this browser keeps for the normal app, and
// the normal app must not change.

const HOUR = 3_600_000
const FORECAST = 'https://api.open-meteo.com/**'

/** The person's real plan: olive skin in Los Angeles. */
const PLAN = JSON.stringify({
  prefs: {
    uid: '',
    schemaVersion: 2,
    location: {
      lat: 34.05,
      lon: -118.24,
      city: 'Los Angeles',
      region: 'California',
      timezone: 'America/Los_Angeles',
    },
    savedLocations: [],
    skinType: 'olive',
    sunscreen: false,
    activities: [],
    tier: 'anonymous',
    onboardingComplete: true,
    hiddenActivitySuggestionIds: [],
    collapsedActivityCategories: [],
    notificationHour: 7,
  },
  since: '2026-06-15',
})
/** The same plan with Spanish chosen in Settings. */
const SPANISH_PLAN = PLAN.replace('"uid":""', '"uid":"","language":"es"')

async function open(
  page: Page,
  path: string,
  { at = HARNESS_NOW_MS, plan = true, spanish = false } = {},
) {
  await page.route('https://geocoding-api.open-meteo.com/**', route =>
    route.fulfill({
      json: {
        results: [
          {
            name: 'Pasadena',
            admin1: 'California',
            country: 'United States',
            latitude: 34.1478,
            longitude: -118.1445,
            timezone: 'America/Los_Angeles',
          },
        ],
      },
    }),
  )
  await page.route(FORECAST, route => route.fulfill({ json: buildRawForecast(at) }))
  await startClock(page, at)
  // The real storage, as an earlier visit left it: written once, on a page of the site
  // that is not the app.
  await page.goto('/robots.txt')
  await page.evaluate(
    ([guest, language]) => {
      localStorage.setItem('solara.analytics-consent.v1', 'declined')
      if (guest) localStorage.setItem('solara_guest', guest)
      if (language) localStorage.setItem('solara_language', language)
    },
    [plan ? (spanish ? SPANISH_PLAN : PLAN) : null, spanish ? 'es' : null],
  )
  const before = await realStorage(page)
  await page.goto(path)
  return before
}

/** What the browser itself keeps for the site, read from a page without the preview. */
async function realStorage(page: Page) {
  const other = await page.context().newPage()
  await other.goto('/robots.txt')
  const entries = await other.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()))
  await other.close()
  return entries
}

const card = (page: Page) => page.getByTestId('right-now')
const answer = (page: Page) => card(page).getByRole('heading')

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze()
  expect(
    violations.map(v => `${v.id}: ${v.nodes.map(n => n.target.join(' ')).join(', ')}`),
  ).toEqual([])
}

test('the dashboard preview answers first and says it once', async ({ page }) => {
  await open(page, '/app/?preview=dashboard')
  await expect(answer(page)).toHaveText(/sun protection|Keep to the shade/)
  await expect(page.getByTestId('right-now-uv')).toContainText('UV now 7.0 High')
  // The copy of the person's own plan.
  await expect(card(page)).toContainText('olive skin')
  await expect(page.getByTestId('burn-metric')).toHaveCount(0)
  await expect(page.getByTestId('vitd-metric')).toBeVisible()

  // The rest of the briefing is folded, without what the card already says.
  const briefing = page.getByTestId('daily-briefing')
  await expect(briefing).toBeHidden()
  await card(page).getByText('Today at a glance').click()
  await expect(briefing.locator('[data-line="peak"]')).toBeVisible()
  await expect(briefing.locator('[data-line="burn"], [data-line="tip"]')).toHaveCount(0)
  await expectAccessible(page)

  await page.getByRole('button', { name: 'Edit skin type' }).click()
  await expect(page.getByRole('dialog', { name: 'Settings' })).toBeVisible()
})

test('another day answers for that day', async ({ page }) => {
  await open(page, '/app/?preview=dashboard')
  await page.getByRole('button', { name: /^Tomorrow/ }).click()
  await expect(answer(page)).toHaveText(/^Tomorrow: /)
  await expect(page.getByTestId('right-now-uv')).toContainText('Peak UV')
  await expect(card(page)).not.toContainText('now')
})

test('after sunset the sun is down', async ({ page }) => {
  await open(page, '/app/?preview=dashboard', { at: HARNESS_NOW_MS + 11 * HOUR })
  await expect(answer(page)).toHaveText('Fine to go out: the sun is down')
  await expect(page.getByTestId('right-now-uv')).toHaveCount(0)
})

test('an old forecast is never said to be now', async ({ page }) => {
  await open(page, '/app/?preview=dashboard')
  await expect(page.getByTestId('right-now-uv')).toContainText('UV now')
  // Two hours later the forecast service does not answer.
  await page.unroute(FORECAST)
  await page.route(FORECAST, route => route.fulfill({ status: 503, body: 'down' }))
  await page.clock.setSystemTime(HARNESS_NOW_MS + 2 * HOUR)
  await page.reload()
  await page.clock.setSystemTime(HARNESS_NOW_MS + 2 * HOUR)
  await expect(page.getByTestId('right-now-uv')).toContainText('UV at 12pm')
  await expect(card(page)).toContainText('By an older forecast')
  await expect(card(page)).not.toContainText('now')
})

test('no forecast keeps the advice for not knowing', async ({ page }) => {
  await page.route(FORECAST, route => route.fulfill({ status: 503, body: 'down' }))
  await page.addInitScript(plan => localStorage.setItem('solara_guest', plan), PLAN)
  await page.goto('/app/?preview=dashboard')
  await expect(page.getByRole('heading', { name: 'No forecast yet' })).toBeVisible()
  await expect(card(page)).toHaveCount(0)
})

test('the setup preview is place, skin type, dashboard, and saves nothing real', async ({
  page,
}) => {
  const before = await open(page, '/app/?preview=setup')
  // The real plan does not show: setup starts from the beginning.
  const progress = page.getByRole('progressbar', { name: 'Setup progress' })
  await expect(progress).toHaveAttribute('aria-valuetext', 'Step 1 of 2')
  await page.getByLabel('City or location').fill('Pasadena')
  await page.getByRole('button', { name: 'Go' }).click()

  await expect(page.getByRole('heading', { name: 'Your skin type' })).toBeVisible()
  await expect(progress).toHaveAttribute('aria-valuetext', 'Step 2 of 2')
  // Nothing is chosen in advance, and the button says so and leads to the choices.
  await expect(page.locator('button[aria-pressed="true"]')).toHaveCount(0)
  const blocked = page.getByRole('button', { name: 'Choose your skin type first' })
  await expect(blocked).toHaveAttribute('aria-disabled', 'true')
  await expectAccessible(page)
  await blocked.focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('button[aria-pressed]').first()).toBeFocused()
  await expect(page.getByRole('heading', { name: 'Your skin type' })).toBeVisible()

  await page.getByRole('button', { name: /^Medium/ }).click()
  await page.getByRole('button', { name: "See today's plan" }).click()
  await expect(answer(page)).toBeVisible()
  await expect(card(page)).toContainText('medium skin')
  expect(await realStorage(page)).toBe(before)

  // A reload goes on where the preview was, and so does a trip around the site.
  await page.reload()
  await expect(card(page)).toContainText('medium skin')
  await page.goto('/privacy/')
  await page.goto('/app/')
  await expect(card(page)).toContainText('medium skin')

  // Another tab, and this one once switched off, show the real plan.
  const tab = await page.context().newPage()
  await tab.route(FORECAST, route => route.fulfill({ json: buildRawForecast() }))
  await startClock(tab)
  await tab.goto('/app/')
  await expect(tab.getByTestId('burn-metric')).toContainText('olive skin')
  await tab.close()
  await page.goto('/app/?preview=off')
  await expect(page.getByTestId('burn-metric')).toContainText('olive skin')
  await expect(card(page)).toHaveCount(0)
})

test('the normal app never downloads the preview', async ({ page, baseURL }) => {
  const recording = recordScripts(page, baseURL!)
  await open(page, '/app/')
  await expect(page.getByTestId('burn-metric')).toBeVisible()
  await expect(page.getByTestId('daily-briefing')).toBeVisible()
  await expect(card(page)).toHaveCount(0)
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0)
  const scripts = await recording.scripts()
  expect(scripts.length).toBeGreaterThan(5)
  for (const { url, body } of scripts)
    expect(body.toString('utf8'), url).not.toMatch(/Fine to go out|solara_preview:/)
})

test('the preview is not indexed, listed or linked', async ({ page, request }) => {
  expect(await (await request.get('/sitemap.xml')).text()).not.toContain('preview')
  for (const path of ['/', '/app/'])
    expect(await (await request.get(path)).text()).not.toMatch(/href="[^"]*[?&]preview=/)
  await open(page, '/app/?preview=dashboard')
  await expect(card(page)).toBeVisible()
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow')
  expect(new URL(page.url()).search).toBe('')
})

for (const plan of [true, false])
  test(`the dashboard works in Spanish, ${plan ? 'with' : 'without'} a plan`, async ({ page }) => {
    await open(page, '/app/?preview=dashboard', { spanish: true, plan })
    await expect(page.locator('html')).toHaveAttribute('lang', 'es')
    await expect(page.getByTestId('right-now-uv')).toContainText('UV ahora')
    await expect(card(page)).toContainText(plan ? 'la piel oliva' : 'la piel clara')
    await expect(card(page)).toContainText('FPS')
  })

test.describe('on a device in Spanish', () => {
  test.use({ locale: 'es-MX' })
  test('setup and its dashboard are in Spanish', async ({ page }) => {
    await open(page, '/app/?preview=setup', { plan: false })
    await page.getByRole('combobox', { name: 'Ciudad o lugar' }).fill('Pasadena')
    await page.getByRole('button', { name: 'Ir', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Primero elige tu tipo de piel' })).toBeVisible()
    await page.getByRole('button', { name: /Tipo II\b/ }).click()
    await page.getByRole('button', { name: 'Ver el plan de hoy' }).click()
    await expect(page.getByTestId('right-now-uv')).toContainText('UV ahora')
  })
})
