import { mkdirSync } from 'node:fs'
import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test'
import { captureScreen, preparePage } from './capture'
import { HARNESS_MARKER, HARNESS_PLACES } from './fixtures'
import { prepareLiveDashboard } from './live-forecast'
import { SUN_PHASE_PLACES, localInstant, sunPhaseRaw } from './sun-phase-fixtures'

// Two small dashboard fixes (ROADMAP item 31):
// - at 320 px the header cut the place name to "San Luis O..." (even "Los Angeles" lost
//   its end on a signed-in account); a two-line name then wrapped "Los Angeles" beside
//   Spanish's longer "Iniciar sesión", so the name now keeps one line, reads in full
//   where it fits (always "Los Angeles"), and otherwise ends in an ellipsis with the full
//   name as the button's accessible name and title;
// - while the sun is up but UV is under 0.5 (5:20pm in Los Angeles in late October), the
//   burn and vitamin D cards said "None" in the 23 px type of a number; they now say
//   "No burn risk" and "UV too low" in a smaller type, at the same height as a number.

// Optional copies at 320, 390 and 1280 px for review (POLISH_SHOTS=<folder>).
const SHOTS = process.env.POLISH_SHOTS
if (SHOTS) mkdirSync(SHOTS, { recursive: true })

const LA = SUN_PHASE_PLACES.find(place => place.param === 'los-angeles')!

const mobile = (t: TestInfo) => t.project.name.startsWith('mobile')
const widths = (t: TestInfo) => (mobile(t) ? [320, 390] : [1280])
const scheme = (t: TestInfo) => t.project.name.split('-')[1]

/** Sets the viewport to `width` and lets anything the new width set off settle. */
async function resizeTo(page: Page, t: TestInfo, width: number) {
  await page.setViewportSize({ width, height: mobile(t) ? 844 : 900 })
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(a => a.effect?.getTiming().iterations !== Infinity)
        .map(a => a.finished.catch(() => undefined)),
    ),
  )
}

async function expectNoSidewaysScroll(page: Page, what: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(overflow, `${what} scrolls sideways`).toBeLessThanOrEqual(0)
}

/** Runs `check` at each width, then proves nothing scrolls sideways and saves a copy. */
async function atEachWidth(
  page: Page,
  t: TestInfo,
  name: string,
  shot: Locator,
  check: (width: number) => Promise<void>,
) {
  // Widths depend on the web font: measure once it has loaded, not in the fallback.
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  for (const width of widths(t)) {
    await resizeTo(page, t, width)
    if (SHOTS) {
      await shot.scrollIntoViewIfNeeded()
      await shot.screenshot({
        path: `${SHOTS}/${name}-${width}-${scheme(t)}.png`,
        animations: 'disabled',
        caret: 'hide',
      })
    }
    await check(width)
    await expectNoSidewaysScroll(page, `${name} at ${width} px`)
  }
}

type Box = { x: number; y: number; width: number; height: number }
const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height

// Short and long names, in English and Spanish, beside a guest's Settings and Sign in or an
// account's profile switcher and menu.
const HEADER_PLACES = [
  'los-angeles',
  'ojai',
  'san-francisco',
  'ciudad-de-mexico',
  'rio-de-janeiro',
  'san-luis-obispo',
] as const
// Names that read in full beside every set of controls, in both languages, from 320 px,
// and from 390 px. Longer ones may end in an ellipsis on a phone.
const IN_FULL_FROM_320 = new Set(['Los Angeles', 'Ojai'])
const IN_FULL_FROM_390 = new Set([...IN_FULL_FROM_320, 'San Francisco', 'Rio de Janeiro'])

/** Shows the plan in `place` without a reload (HarnessApp's solaraHarnessPlace). */
async function showPlace(page: Page, place: string) {
  const shown = await page.evaluate(
    key =>
      (window as Window & { solaraHarnessPlace?: (key: string) => boolean }).solaraHarnessPlace?.(
        key,
      ) ?? false,
    place,
  )
  expect(shown, `the harness shows ${place}`).toBe(true)
}

for (const language of ['en', 'es'] as const) {
  for (const tier of ['guest', 'paid'] as const) {
    test(`header: the place name stays on one line (${language}, ${tier})`, async ({ page }, t) => {
      // Every place at every width on one page: the place changes in place instead of a
      // reload per place, each width is set once, and the page is audited whole once and
      // its header for each other place (only the header changes). It took about 15 s
      // locally with a reload and a whole-page audit per place, and once timed out on CI.
      const capture = await preparePage(page, t)
      if (language === 'es') {
        await page.addInitScript(() => {
          try {
            window.localStorage.setItem('solara_language', 'es')
          } catch {}
        })
      }
      await page.goto(`/harness/?screen=dashboard&tier=${tier}&place=${HEADER_PLACES[0]}`)
      await expect(page.getByTestId(HARNESS_MARKER)).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('lang', language)
      const header = page.locator('header').first()
      const name = header.getByTestId('header-place-name')
      /** Shows `place` and checks its name reads in full to assistive technology. */
      const show = async (place: (typeof HEADER_PLACES)[number]) => {
        const city = HARNESS_PLACES[place]!.city
        await showPlace(page, place)
        // The full name stays the button's accessible name and its title, however much shows.
        const button = header.getByRole('button', { name: city, exact: true })
        await expect(name).toHaveText(city)
        await expect(button).toHaveAttribute('title', city)
        return { city, button }
      }
      await page.evaluate(async () => {
        await document.fonts.ready
      })
      for (const width of widths(t)) {
        await resizeTo(page, t, width)
        for (const place of HEADER_PLACES) {
          const { city, button } = await show(place)
          if (SHOTS) {
            await header.screenshot({
              path: `${SHOTS}/header-${place}-${tier}-${language}-${width}-${scheme(t)}.png`,
              animations: 'disabled',
              caret: 'hide',
            })
          }
          const at = `"${city}" at ${width} px (${language}, ${tier})`
          const shape = await name.evaluate(el => {
            const style = getComputedStyle(el)
            return {
              height: el.getBoundingClientRect().height,
              lineHeight: parseFloat(style.lineHeight),
              cut: el.scrollWidth > el.clientWidth + 1,
              ellipsis: style.textOverflow === 'ellipsis' && style.whiteSpace === 'nowrap',
            }
          })
          // One line, never two (Spanish's "Iniciar sesión" once pushed "Los Angeles" onto two).
          expect(shape.height, `${at} takes more than one line`).toBeLessThanOrEqual(
            shape.lineHeight + 1,
          )
          // When it does not fit, it ends in an ellipsis rather than being clipped.
          expect(shape.ellipsis, `${at} would not end in an ellipsis`).toBe(true)
          const inFull =
            width >= 1024 ||
            IN_FULL_FROM_320.has(city) ||
            (width >= 390 && IN_FULL_FROM_390.has(city))
          if (inFull) {
            expect(shape.cut, `${at} is cut off`).toBe(false)
          }
          // Each control keeps its own room: no two overlap, and all sit inside the screen.
          const controls = [
            header.getByRole('button', { name: 'Solara' }),
            button,
            ...(await header.locator('[data-header-controls] > *:visible').all()),
          ]
          const boxes = (await Promise.all(controls.map(c => c.boundingBox()))) as Box[]
          boxes.forEach((box, i) => {
            expect(box.x).toBeGreaterThanOrEqual(0)
            expect(box.x + box.width).toBeLessThanOrEqual(width)
            for (const other of boxes.slice(0, i)) expect(overlaps(box, other)).toBe(false)
          })
          // The header keeps its single row.
          const height = (await header.boundingBox())!.height
          expect(height, `header height for ${at}`).toBeLessThanOrEqual(53)
          await expectNoSidewaysScroll(page, at)
        }
      }
      if (mobile(t)) await page.setViewportSize({ width: 320, height: 844 })
      for (const [i, place] of HEADER_PLACES.entries()) {
        await show(place)
        await captureScreen(page, t, capture, {
          name: `header-${place}-${tier}-${language}${mobile(t) ? '-320' : ''}`,
          fullPage: false,
          audit: i === 0 ? undefined : 'header',
        })
      }
      expect(capture.pageErrors).toEqual([])
    })
  }
}

/** The live dashboard in Los Angeles at `hhmm`, with the live reading set to `uv`. */
async function evening(page: Page, t: TestInfo, hhmm: string, uv?: number) {
  const at = localInstant(LA, hhmm)
  return prepareLiveDashboard(page, t, {
    at,
    tier: 'guest',
    edit: () => {
      const raw = sunPhaseRaw(LA, at)
      return uv === undefined ? raw : { ...raw, current: { ...raw.current, uv_index: uv } }
    },
    query: '&place=los-angeles',
  })
}

/** The two cards' value and detail lines, and their boxes. */
async function metrics(page: Page) {
  const read = async (id: string) => {
    const card = page.getByTestId(id)
    const value = card.getByTestId('metric-value')
    return {
      card,
      value,
      detail: card.getByTestId('metric-detail'),
      box: (await card.boundingBox())!,
      valueBox: (await value.boundingBox())!,
      fontSize: await value.evaluate(el => parseFloat(getComputedStyle(el).fontSize)),
    }
  }
  return { burn: await read('burn-metric'), vitD: await read('vitd-metric') }
}

test('after 5pm with the sun still up, the cards say why there is no estimate', async ({
  page,
}, t) => {
  const capture = await evening(page, t, '17:20')
  await expect(page.getByTestId('uv-readout')).toContainText('Low now')
  const row = page.getByTestId('exposure-metrics')
  await atEachWidth(page, t, 'metrics-low-uv', row, async width => {
    const { burn, vitD } = await metrics(page)
    await expect(burn.value).toHaveText('No burn risk')
    await expect(burn.detail).toHaveText(/^Until \d+(:\d\d)?am tomorrow$/)
    await expect(vitD.value).toHaveText('UV too low')
    await expect(vitD.detail).toHaveText(/^Until \d+(:\d\d)?am tomorrow$/)
    // Sized like the dashboard's other words, not like a number, on one line each.
    for (const m of [burn, vitD]) {
      expect(m.fontSize, `empty value size at ${width} px`).toBeLessThanOrEqual(16)
      expect(await m.value.evaluate(el => el.getClientRects().length)).toBe(1)
      expect(await m.value.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    }
    // Side by side at every width, at the same height and with their lines aligned.
    expect(Math.abs(burn.box.y - vitD.box.y)).toBeLessThanOrEqual(1)
    expect(Math.abs(burn.box.height - vitD.box.height)).toBeLessThanOrEqual(1)
    expect(Math.abs(burn.valueBox.y - vitD.valueBox.y)).toBeLessThanOrEqual(1)
  })
  // A screen reader hears words, not a bare "None".
  await expect(page.getByTestId('burn-metric')).toContainText('No burn risk')
  if (mobile(t)) await page.setViewportSize({ width: 320, height: 844 })
  await page.getByTestId('exposure-metrics').scrollIntoViewIfNeeded()
  await captureScreen(page, t, capture, { name: 'metrics-low-uv-320', fullPage: false })
})

test('a burn time beside "UV too low" keeps both cards the same height', async ({ page }, t) => {
  const capture = await evening(page, t, '17:20', 0.7)
  const row = page.getByTestId('exposure-metrics')
  // A number card, measured once with both cards empty, sets the height to match.
  await atEachWidth(page, t, 'metrics-mixed', row, async width => {
    const { burn, vitD } = await metrics(page)
    // "45 min", "2 h 47 min": one duration style (REVIEW9 QA L3), never "167m".
    // A no-break space holds each number to its unit (REVIEW10 QA L6).
    await expect(burn.value).toHaveText(/^(\d+\u00a0h)?( ?\d+\u00a0min)?$/)
    // Spoken as minutes, not "m".
    expect(await burn.card.innerText()).not.toContain('None')
    await expect(burn.card.getByTestId('metric-value-spoken')).toHaveText(
      /^(\d+ hours? ?)?(\d+ minutes?)?$/,
    )
    await expect(vitD.value).toHaveText('UV too low')
    expect(burn.fontSize).toBeGreaterThan(20)
    expect(
      Math.abs(burn.box.height - vitD.box.height),
      `heights at ${width} px`,
    ).toBeLessThanOrEqual(1)
    // The words sit on the number's line, so the detail lines start level too.
    const details = await Promise.all([burn.detail.boundingBox(), vitD.detail.boundingBox()])
    expect(Math.abs(details[0]!.y - details[1]!.y)).toBeLessThanOrEqual(1)
  })
  if (mobile(t)) await page.setViewportSize({ width: 320, height: 844 })
  await page.getByTestId('exposure-metrics').scrollIntoViewIfNeeded()
  await captureScreen(page, t, capture, { name: 'metrics-mixed-320', fullPage: false })
})

// Found on the same pass at 320 px: the third day chip ("More days") dropped to a row of
// its own beside an empty refresh row, and "Best day this week" split "6pm–" / "6:45pm".
test('the day chips share one row, and a best-day time never splits', async ({ page }, t) => {
  const capture = await preparePage(page, t)
  await page.goto('/harness/?screen=dashboard&tier=paid')
  await expect(page.getByTestId(HARNESS_MARKER)).toBeVisible()
  const picker = page.getByTestId('day-picker')
  const rows = page.getByTestId('plan-ahead-when')
  await expect(rows.first()).toBeVisible()
  await atEachWidth(page, t, 'day-picker', picker, async width => {
    // One row: every button's middle on the same line (the refresh button is shorter).
    const middles = await picker.getByRole('button').evaluateAll(buttons =>
      buttons.map(b => {
        const r = b.getBoundingClientRect()
        return r.top + r.height / 2
      }),
    )
    expect(middles.length).toBe(4)
    expect(
      Math.max(...middles) - Math.min(...middles),
      `day picker rows at ${width} px`,
    ).toBeLessThanOrEqual(2)
    for (const row of await rows.all()) {
      // Each part on one line (an element with several text nodes reports a rect per
      // node, so count lines by height).
      for (const part of await row.locator('span').all()) {
        // One line is at most about 1.6 em tall, two at least 2.4 em.
        const ems = await part.evaluate(
          el => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).fontSize),
        )
        expect(ems, await part.innerText()).toBeLessThan(2)
      }
    }
    if (SHOTS) {
      const plan = page.getByTestId('plan-ahead')
      await plan.scrollIntoViewIfNeeded()
      await plan.screenshot({ path: `${SHOTS}/plan-ahead-${width}-${scheme(t)}.png` })
    }
  })
  if (mobile(t)) await page.setViewportSize({ width: 320, height: 844 })
  await captureScreen(page, t, capture, { name: 'day-picker-320', fullPage: false })
})

// ROADMAP item 63: with "Book" in the row there is no room for all of it on many phones, nor
// in a narrow desktop window's column, and the UV pill lay over the time. Spanish times and
// times on the half hour are the longest; in the next-slot card they ran past its edge.
test('long times keep to their cards, clear of the UV pill and "Book"', async ({ page }, t) => {
  test.skip(!mobile(t), 'sets its own widths')
  await preparePage(page, t)
  for (const language of ['en', 'es']) {
    await page.addInitScript(l => window.localStorage.setItem('solara_language', l), language)
    for (const fixture of ['', '&fixture=peak-late']) {
      await page.goto(`/harness/?screen=dashboard&scheduled=synced${fixture}`)
      const rows = page.getByTestId('plan-ahead-row')
      await expect(rows).toHaveCount(4)
      await expect(rows.first().getByRole('button')).toBeVisible()
      for (const width of [320, 340, 360, 375, 390, 414, 1024]) {
        await page.setViewportSize({ width, height: 844 })
        const at = `${language}${fixture} at ${width} px`
        expect.soft(await rows.evaluateAll(clashesInRows), at).toEqual([])
        expect.soft(await rows.evaluateAll(cutNames), at).toEqual([])
        const time = page.getByTestId('hero-time')
        expect.soft(await time.evaluate(el => el.scrollWidth - el.clientWidth), at).toBe(0)
        await expectNoSidewaysScroll(page, at)
      }
    }
  }
})

/** Runs in the page: the activity names in best-day rows that are not shown whole. */
function cutNames(rows: Element[]): string[] {
  return rows.flatMap(row => {
    const name = row.querySelector('p')!
    return name.scrollWidth > name.clientWidth ? [name.innerText] : []
  })
}

/** Runs in the page: what lies over something else in a best-day row, or sticks out of it. */
function clashesInRows(rows: Element[]): string[] {
  return rows.flatMap(row => {
    const when = row.querySelector('[data-testid="plan-ahead-when"]')!
    const parts = {
      time: when.lastElementChild!,
      pill: when.parentElement!.nextElementSibling!.lastElementChild!,
      book: row.querySelector('button')!,
    }
    const boxes = Object.entries(parts).map(([name, el]) => ({
      name,
      box: el.getBoundingClientRect(),
    }))
    const edge = row.getBoundingClientRect().right
    return boxes.flatMap(({ name, box }, i) => [
      ...(box.right > edge ? [`${row.textContent}: ${name} sticks out`] : []),
      ...boxes
        .slice(i + 1)
        .filter(
          ({ box: other }) =>
            box.left < other.right &&
            other.left < box.right &&
            box.top < other.bottom &&
            other.top < box.bottom,
        )
        .map(({ name: other }) => `${row.textContent}: ${name} and ${other}`),
    ])
  })
}
