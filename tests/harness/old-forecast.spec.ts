import { expect, test, type BrowserContext, type Page, type TestInfo } from '@playwright/test'
import { captureScreen, preparePage } from './capture'
import { HARNESS_MARKER, buildRawForecast } from './fixtures'
import { NOW_MS, type Raw } from './live-forecast'

// What the dashboard says from an older forecast (ROADMAP item 59): the forecast is
// fetched at 10:30am, then the app is opened again hours or days later, offline or while
// the forecast service answers with something unusable. "Now" must come from the forecast
// for that hour, never from the 10:30am reading; the last good forecast must survive a
// broken answer; and an old one must say how old it is.
//
// Screenshots: 390 px (mobile projects) and 1280 px (desktop projects), light and dark.

const HOUR = 3_600_000
const DAY = 24 * HOUR
const OFFLINE = "Object.defineProperty(Navigator.prototype, 'onLine', { get: () => false })"

interface Visit {
  at: number
  /** The provider's answer: a forecast (or what gives it at each request), or null when it fails. */
  answer?: Raw | (() => Raw | null) | null
  offline?: boolean
  spanish?: boolean
}

/** Opens the live-data dashboard at `at` in a new tab, with what the browser kept. */
async function visit(
  context: BrowserContext,
  testInfo: TestInfo,
  { at, answer = null, offline = false, spanish = false }: Visit,
) {
  const page = await context.newPage()
  const size = page.viewportSize()
  if (size && size.width > 1280) await page.setViewportSize({ width: 1280, height: size.height })
  const requests = { count: 0 }
  const capture = await preparePage(
    page,
    testInfo,
    (route, url) => {
      if (url.hostname !== 'api.open-meteo.com') return false
      requests.count++
      const raw = typeof answer === 'function' ? answer() : answer
      return raw
        ? route.fulfill({ contentType: 'application/json', body: JSON.stringify(raw) })
        : route.fulfill({ status: 503, body: 'down' })
    },
    { at },
  )
  if (offline) await page.addInitScript(OFFLINE)
  if (spanish) await page.addInitScript(() => localStorage.setItem('solara_language', 'es'))
  await page.goto('/harness/?screen=dashboard&data=live&tier=paid')
  await expect(page.getByTestId(HARNESS_MARKER)).toBeVisible()
  return { page, capture, requests }
}

/** The morning visit that leaves a good forecast in the browser. */
async function fetchedThisMorning(context: BrowserContext, testInfo: TestInfo) {
  const { page } = await visit(context, testInfo, { at: NOW_MS, answer: buildRawForecast() })
  await expect(readout(page)).toContainText('7.0')
  await page.close()
}

const readout = (page: Page) => page.getByTestId('uv-readout')
const strip = (page: Page) =>
  page.getByRole('toolbar', { name: /^(?:UV forecast by hour|Pronóstico UV por hora)$/ })
const bar = (page: Page, hour: number) => strip(page).locator(`button[data-hour="${hour}"]`)
const stored = (page: Page) => page.evaluate(() => localStorage.getItem('solara_forecast'))

test.describe('an old live reading is never "now"', () => {
  for (const { name, after, says } of [
    { name: 'in the evening', after: 12 * HOUR, says: 'Sun is down' },
    { name: 'after midnight', after: 14 * HOUR, says: 'Before sunrise' },
  ]) {
    test(`offline ${name}`, async ({ context }, testInfo) => {
      await fetchedThisMorning(context, testInfo)
      const { page, capture } = await visit(context, testInfo, {
        at: NOW_MS + after,
        offline: true,
      })
      await expect(readout(page)).toContainText(says)
      await expect(readout(page)).not.toContainText('7.0')
      await expect(readout(page)).not.toContainText('burn')
      await expect(page.getByTestId('burn-metric')).toHaveCount(0)
      // In the page at every width, though phones do not show it.
      await expect(page.getByTitle('Current UV index 0.0, Low')).toHaveCount(1)
      await captureScreen(page, testInfo, capture, {
        name: `old-forecast-${after / HOUR}h`,
        fullPage: false,
      })
    })
  }

  test('offline in the afternoon, the readout names the hour it is for', async ({
    context,
  }, testInfo) => {
    await fetchedThisMorning(context, testInfo)
    const { page } = await visit(context, testInfo, { at: NOW_MS + 5 * HOUR, offline: true })
    await expect(bar(page, 15)).toContainText('3pm')
    await expect(readout(page)).toContainText('at 3pm')
    await expect(readout(page)).not.toContainText('now')
  })

  test('an hour without data says so', async ({ context }, testInfo) => {
    // 3pm is unknown in the stored forecast: its UV is on the 4pm label.
    const raw = buildRawForecast()
    raw.hourly.uv_index[16] = null
    const first = await visit(context, testInfo, { at: NOW_MS, answer: raw })
    await expect(readout(first.page)).toContainText('7.0')
    await first.page.close()
    const { page, capture } = await visit(context, testInfo, {
      at: NOW_MS + 5 * HOUR,
      offline: true,
    })
    await expect(readout(page)).toContainText('No data')
    await expect(readout(page)).not.toContainText('7.0')
    await expect(page.getByTestId('burn-metric')).toHaveCount(0)
    await expect(page.getByTitle(/Current UV index/)).toHaveCount(0)
    await captureScreen(page, testInfo, capture, { name: 'old-forecast-gap', fullPage: false })
  })
})

/** What Open-Meteo answers at `at`, dated by its own clock as it does: in steps of 15 minutes. */
function answerAt(at: number): Raw {
  const step = HOUR / 4
  const offset = -7 * HOUR
  const time = new Date(Math.floor(at / step) * step + offset).toISOString().slice(0, 16)
  const raw = buildRawForecast(at)
  return { ...raw, utc_offset_seconds: offset / 1000, current: { ...raw.current, time } }
}

// The device's clock is 3 h 30 min fast while the forecast loads: it really is 7am, but a page
// left open has it as fetched at 10:30am (the stored copy goes by the provider's time, 7am).
// Then the clock is put right.
test.describe("a clock that was fast never keeps an old reading as 'now'", () => {
  const FAST = 3.5 * HOUR
  const AT_7AM = '0.6'
  /** 9:30am, on a clock that is right again: for a page left open, before the fetch. */
  const RIGHTED = NOW_MS - HOUR
  /** 10:45am, on a clock that is right again: for a page left open, 15 minutes after it. */
  const LATER = NOW_MS + HOUR / 4

  async function fetchedWithFastClock(context: BrowserContext, testInfo: TestInfo) {
    const { page } = await visit(context, testInfo, { at: NOW_MS, answer: answerAt(NOW_MS - FAST) })
    await expect(readout(page)).toContainText(AT_7AM)
    await page.close()
  }

  for (const { name, at, uv } of [
    { name: 'before the time it was dated', at: RIGHTED, uv: '5.0' },
    { name: 'after the time it was dated', at: LATER, uv: '7.5' },
  ]) {
    test(`opened again online ${name}, it loads a new forecast`, async ({ context }, testInfo) => {
      test.skip(testInfo.project.name.endsWith('dark'), 'logic check')
      await fetchedWithFastClock(context, testInfo)
      const { page, requests } = await visit(context, testInfo, { at, answer: answerAt(at) })
      await expect.poll(() => requests.count).toBe(1)
      await expect(readout(page)).toContainText(uv)
      await expect(readout(page)).toContainText('now')
      await expect(page.getByText(/Showing the forecast/)).toHaveCount(0)
    })
  }

  for (const { name, at, says } of [
    { name: 'before the time it was dated', at: RIGHTED, says: 'at 9am' },
    { name: 'after the time it was dated', at: LATER, says: 'at 10am' },
  ]) {
    test(`opened again offline ${name}, it shows the forecast for the hour`, async ({
      context,
    }, testInfo) => {
      test.skip(at === LATER && testInfo.project.name.endsWith('dark'), 'logic check')
      await fetchedWithFastClock(context, testInfo)
      const { page, capture } = await visit(context, testInfo, { at, offline: true })
      await expect(readout(page)).toContainText(says)
      await expect(readout(page)).not.toContainText('now')
      await expect(readout(page)).not.toContainText(AT_7AM)
      await expect(page.getByRole('status').filter({ hasText: "You're offline" })).toContainText(
        'Showing the forecast from 7am',
      )
      if (at === RIGHTED) {
        await captureScreen(page, testInfo, capture, {
          name: 'old-forecast-clock',
          fullPage: false,
        })
      }
    })
  }

  test('a tab left open loads a new forecast', async ({ context }, testInfo) => {
    test.skip(testInfo.project.name.endsWith('dark'), 'logic check')
    let at = NOW_MS - FAST
    const { page, requests } = await visit(context, testInfo, {
      at: NOW_MS,
      answer: () => answerAt(at),
    })
    await expect(readout(page)).toContainText(AT_7AM)
    expect(requests.count).toBe(1)
    at = RIGHTED
    await page.clock.setSystemTime(RIGHTED)
    // The next minute.
    await page.clock.fastForward('01:00')
    await expect.poll(() => requests.count).toBe(2)
    await expect(readout(page)).toContainText('5.0')
    await expect(readout(page)).toContainText('now')
  })

  test('a tab that slept past the time it was dated loads a new forecast', async ({
    context,
  }, testInfo) => {
    test.skip(testInfo.project.name.endsWith('dark'), 'logic check')
    let at = NOW_MS - FAST
    const { page, requests } = await visit(context, testInfo, {
      at: NOW_MS,
      answer: () => answerAt(at),
    })
    await expect(readout(page)).toContainText(AT_7AM)
    // The clock was put right in the meantime, so the browser sees only 15 minutes go by.
    at = LATER
    await page.clock.setSystemTime(LATER)
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expect.poll(() => requests.count).toBe(2)
    await expect(readout(page)).toContainText('7.5')
    await expect(readout(page)).toContainText('now')
  })

  test('a tab left open whose refresh fails shows the forecast for the hour', async ({
    context,
  }, testInfo) => {
    test.skip(testInfo.project.name.endsWith('dark'), 'logic check')
    let up = true
    const { page } = await visit(context, testInfo, {
      at: NOW_MS,
      answer: () => (up ? answerAt(NOW_MS - FAST) : null),
    })
    await expect(readout(page)).toContainText(AT_7AM)
    up = false
    await page.clock.setSystemTime(RIGHTED)
    await page.clock.fastForward('01:00')
    await expect(readout(page)).toContainText('at 9am')
    await expect(readout(page)).not.toContainText(AT_7AM)
    await expect(page.getByText(/The forecast service isn't answering/)).toContainText('7am', {
      timeout: 15_000,
    })
  })

  test('a tab left open through a longer outage shows the forecast for the hour', async ({
    context,
  }, testInfo) => {
    test.skip(testInfo.project.name.endsWith('dark'), 'logic check')
    let up = true
    const { page } = await visit(context, testInfo, {
      at: NOW_MS,
      answer: () => (up ? answerAt(NOW_MS - FAST) : null),
    })
    await expect(readout(page)).toContainText(AT_7AM)
    // The clock says 2:15pm when it is put right, to 10:45am.
    up = false
    await page.clock.fastForward(LATER + FAST - NOW_MS)
    await expect(readout(page)).toContainText('at 2pm')
    await page.clock.setSystemTime(LATER)
    await page.clock.fastForward('01:00')
    await expect(readout(page)).toContainText('at 10am')
    await expect(readout(page)).not.toContainText(AT_7AM)
  })

  test('a tab left open while the clock goes back a day shows the advice', async ({
    context,
  }, testInfo) => {
    test.skip(testInfo.project.name.endsWith('dark'), 'logic check')
    const { page } = await visit(context, testInfo, { at: NOW_MS, answer: answerAt(NOW_MS) })
    await expect(readout(page)).toContainText('7.0')
    // The forecast has no hours for that day, and none can be loaded.
    await page.clock.setSystemTime(NOW_MS - DAY)
    await page.clock.fastForward('01:00')
    await expect(page.getByTestId('no-forecast-advice')).toBeVisible({ timeout: 15_000 })
  })

  for (const { name, clock, later, uv } of [
    // Two hours ahead, more than the 90 minutes that a reading may be old.
    { name: 'ahead of a clock just put right', clock: NOW_MS, later: NOW_MS - 2 * HOUR, uv: '2.9' },
    { name: 'behind a right clock after sleep', clock: NOW_MS - FAST, later: NOW_MS, uv: '7.0' },
  ]) {
    test(`a screen that is ${name} shows the new reading`, async ({ context }, testInfo) => {
      test.skip(testInfo.project.name.endsWith('dark'), 'logic check')
      let at = NOW_MS - FAST
      const { page, requests } = await visit(context, testInfo, {
        at: clock,
        answer: () => answerAt(at),
      })
      await expect(readout(page)).toContainText(AT_7AM)
      // The network is back before the screen's next minute.
      at = later
      await page.clock.setSystemTime(later)
      await page.evaluate(() => window.dispatchEvent(new Event('online')))
      await expect(readout(page)).toContainText(uv)
      await expect(readout(page)).toContainText('now')
      expect(requests.count).toBe(2)
    })
  }
})

test.describe('a broken answer never replaces a good forecast', () => {
  const edited = (edit: (raw: Raw) => void): Raw => {
    const raw = buildRawForecast(NOW_MS + HOUR)
    edit(raw)
    return raw
  }
  const BROKEN: Record<string, Raw> = {
    'a too short UV series': edited(raw => {
      raw.hourly.uv_index = raw.hourly.uv_index.slice(0, 5)
    }),
    'UV that is all null': edited(raw => {
      raw.hourly.uv_index = raw.hourly.uv_index.map(() => null)
    }),
    'no hours': edited(raw => {
      raw.hourly.time = []
    }),
  }
  for (const [name, answer] of Object.entries(BROKEN)) {
    test(`${name}`, async ({ context }, testInfo) => {
      test.skip(testInfo.project.name.endsWith('dark'), 'logic check')
      await fetchedThisMorning(context, testInfo)
      const { page, requests } = await visit(context, testInfo, { at: NOW_MS + HOUR, answer })
      const before = await stored(page)
      await expect(page.getByText(/The forecast service isn't answering/)).toBeVisible({
        timeout: 15_000,
      })
      await expect(page.getByText('No UV data for this period')).toHaveCount(0)
      await expect(bar(page, 13)).toBeVisible()
      expect(await stored(page)).toBe(before)
      expect(requests.count).toBe(2)
      // It keeps trying, like after any failed refresh.
      await page.clock.fastForward('01:05')
      await expect.poll(() => requests.count).toBeGreaterThan(2)
    })
  }

  test('an answer without its last days keeps those days from before', async ({
    context,
  }, testInfo) => {
    test.skip(testInfo.project.name.endsWith('dark'), 'logic check')
    await fetchedThisMorning(context, testInfo)
    const answer = edited(raw => {
      raw.hourly.uv_index = raw.hourly.uv_index.slice(0, 5 * 24)
    })
    const { page, requests } = await visit(context, testInfo, { at: NOW_MS + HOUR, answer })
    await expect.poll(() => requests.count).toBe(1)
    await expect(readout(page)).toContainText('now')
    await page.getByRole('button', { name: 'More days' }).click()
    // The tenth day, June 24, still has its hours.
    await page.getByRole('button', { name: /Jun 24/ }).click()
    await expect(bar(page, 13)).toBeVisible()
    await expect(page.getByText('No UV data for this period')).toHaveCount(0)
  })
})

test.describe('an old forecast shows while it covers today, with its age', () => {
  for (const spanish of [false, true]) {
    test(`offline three days later${spanish ? ' in Spanish' : ''}`, async ({
      context,
    }, testInfo) => {
      await fetchedThisMorning(context, testInfo)
      const { page, capture } = await visit(context, testInfo, {
        at: NOW_MS + 3 * DAY,
        offline: true,
        spanish,
      })
      await expect(strip(page)).toBeVisible()
      await expect(
        page.getByRole('status').filter({ hasText: spanish ? 'sin conexión' : "You're offline" }),
      ).toContainText(spanish ? /15 de jun|15 jun/ : 'Showing the forecast from Jun 15, 10:30am')
      await expect(page.getByTestId('uv-forecast-notes')).toContainText(
        spanish ? 'Confianza media' : 'Fair confidence',
      )
      await captureScreen(page, testInfo, capture, {
        name: `old-forecast-3-days${spanish ? '-es' : ''}`,
        fullPage: false,
      })
    })

    test(`the service fails three days later${spanish ? ' in Spanish' : ''}`, async ({
      context,
    }, testInfo) => {
      await fetchedThisMorning(context, testInfo)
      const { page, capture } = await visit(context, testInfo, { at: NOW_MS + 3 * DAY, spanish })
      await expect(strip(page)).toBeVisible()
      const failed = page.getByText(
        spanish ? /El servicio de pronóstico no responde/ : /The forecast service isn't answering/,
      )
      await expect(failed).toBeVisible({ timeout: 15_000 })
      await expect(failed).toContainText(spanish ? /15 de jun|15 jun/ : 'Jun 15, 10:30am')
      await captureScreen(page, testInfo, capture, {
        name: `old-forecast-failed${spanish ? '-es' : ''}`,
        fullPage: false,
      })
    })
  }

  test('back online, a new forecast replaces it', async ({ context }, testInfo) => {
    test.skip(testInfo.project.name.endsWith('dark'), 'logic check')
    await fetchedThisMorning(context, testInfo)
    const at = NOW_MS + 3 * DAY
    const { page } = await visit(context, testInfo, { at, answer: buildRawForecast(at) })
    await expect(readout(page)).toContainText('now')
    await expect(page.getByText(/Showing the forecast/)).toHaveCount(0)
  })

  for (const spanish of [false, true]) {
    test(`past its last day the general advice shows${spanish ? ' in Spanish' : ''}`, async ({
      context,
    }, testInfo) => {
      await fetchedThisMorning(context, testInfo)
      const { page, capture } = await visit(context, testInfo, {
        at: NOW_MS + 10 * DAY,
        offline: true,
        spanish,
      })
      await expect(page.getByTestId('no-forecast-advice')).toContainText('50+')
      await expect(strip(page)).toHaveCount(0)
      await captureScreen(page, testInfo, capture, {
        name: `old-forecast-expired${spanish ? '-es' : ''}`,
        fullPage: false,
      })
    })
  }
})
