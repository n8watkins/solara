import { mkdirSync, readFileSync } from 'node:fs'
import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test'
import { captureScreen, preparePage } from './capture'
import { HARNESS_NOW_MS } from './clock'
import { HARNESS_MARKER } from './fixtures'

// Burn-time fit and fuller sun-safety advice (ROADMAP item 56): each activity card's fit
// line (in its recommended slot), the hero's, the briefing's fit and advice lines, and the
// sunscreen guidance's gear line, in English and Spanish at 320 and 390 px (mobile
// projects) and 1280 px (desktop), light and dark: nothing cut off, no line wrapping
// inside a time range or a value, no sideways scroll, and a clean axe run.
// "Best day this week", the calendar, a card's windows, booked activities, "Change time", the
// next slot named in the evening and every calendar export say it too when the activity is
// too long at the time they give, and only then.
// FIT_SHOTS=<folder> saves a copy of each part at each width.

const SHOTS = process.env.FIT_SHOTS
if (SHOTS) mkdirSync(SHOTS, { recursive: true })

const mobile = (t: TestInfo) => t.project.name.startsWith('mobile')
const widths = (t: TestInfo) => (mobile(t) ? [320, 390] : [1280])
const scheme = (t: TestInfo) => t.project.name.split('-')[1]

// The harness plan for fair skin at 10:30am on a day that peaks at Extreme: Running (45 min
// under UV 4) waits for 6pm, where fair skin burns in about 45 min, so it needs sunscreen
// to keep a third in hand; Hiking (2 h with SPF, so under UV 8) is too long even with
// sunscreen at 4pm; Tennis (1 h after 4pm, the latest slot) fits unprotected at 7pm. With
// "Plan for a group" (Me and Maya, very fair), Running needs sunscreen too, at Maya's 30 min.
const LANGUAGES = {
  en: {
    runFair: /^Fits with SPF 50\+: without it you'd burn in about 45 min\.$/,
    burnRow: 'about 45 min',
    tooLong: /^Too long even with SPF 50\+ \(you'd burn in about .+\): split it.+\.$/,
    fits: /^Fits without sunscreen: you'd burn in about 1 h 55 min\.$/,
    runGroup: /^Fits with SPF 50\+: without it you'd burn in about 30 min\.$/,
    advice: /wear a hat, sunglasses and sunscreen/,
    gear: 'Add a shirt, a hat and sunglasses, and stay in the shade around midday.',
    howMuch: 'How much sunscreen?',
    timer: 'Sunscreen timer',
    // "Too long" with somewhere to move it to, and the calendar's invitation without it.
    move: /^Too long even with SPF 50\+ \(.+\): split it, or move it to 6am–8am\.$/,
    anywhere: 'session anywhere in this range',
    inRange: 'Schedule your',
    edit: 'Edit Hiking',
    duration: 'Duration',
    sunniest: 'Sunniest',
    save: 'Save activity',
    tomorrow: 'Tomorrow',
    // A window's row names the time its calendar button adds before the sentence.
    atFour: /^4pm–6pm · Too long even with SPF\u00a050\+ \(.+\): split it.+\.$/,
    sixToTen: /^6am–10am · Too long even with SPF\u00a050\+ \(.+\): split it.+\.$/,
    pickedFour: 'Recommended for 4pm: ',
    pickedSeven: 'Recommended for 7pm: ',
    add: 'Add to Google Calendar',
    changeTime: 'Change time',
    saveTime: 'Save time',
    longestTime: '10:45am–12:15pm',
  },
  es: {
    runFair: /^Hazlo con FPS 50\+: sin él te quemarías en unos 45 min\.$/,
    burnRow: 'unos 45 min',
    tooLong: /^Dura demasiado aun con FPS 50\+ \(te quemarías en unos .+\): divídelo.+\.$/,
    fits: /^Puedes hacerlo sin protector solar: te quemarías en unos 1 h 55 min\.$/,
    runGroup: /^Hazlo con FPS 50\+: sin él te quemarías en unos 30 min\.$/,
    advice: /usa sombrero, lentes de sol y protector solar/,
    gear: 'Suma una camiseta, un sombrero y lentes de sol, y quédate a la sombra cerca del mediodía.',
    howMuch: '¿Cuánto protector solar?',
    timer: 'Temporizador de protector solar',
    move: /^Dura demasiado aun con FPS 50\+ \(.+\): divídelo o muévelo a 6 a\.m\. – 8 a\.m\.$/,
    anywhere: 'en cualquier momento de este rango',
    inRange: 'Programa tu sesión',
    edit: 'Editar Hiking',
    duration: 'Duración',
    sunniest: 'Más soleado',
    save: 'Guardar actividad',
    tomorrow: 'Mañana',
    atFour: /^4\sp\.m\.\s–\s6\sp\.m\. · Dura demasiado aun con FPS\s50\+ \(.+\): divídelo.+\.$/,
    sixToTen: /^6\sa\.m\.\s–\s10\sa\.m\. · Dura demasiado aun con FPS\s50\+ \(.+\): divídelo.+\.$/,
    pickedFour: 'Recomendado para las 4 p.m.: ',
    pickedSeven: 'Recomendado para las 7 p.m.: ',
    add: 'Agregar a Google Calendar',
    changeTime: 'Cambiar la hora',
    saveTime: 'Guardar la hora',
    longestTime: '10:45 a.m. – 12:15 p.m.',
  },
} as const

/** At each width: a copy of `part`, nothing cut off in it, and no sideways scroll. */
async function atEachWidth(page: Page, t: TestInfo, name: string, part: Locator) {
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  for (const width of widths(t)) {
    await page.setViewportSize({ width, height: mobile(t) ? 844 : 900 })
    await part.scrollIntoViewIfNeeded()
    if (SHOTS) {
      await part.screenshot({
        path: `${SHOTS}/${name}-${width}-${scheme(t)}.png`,
        animations: 'disabled',
        caret: 'hide',
      })
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    expect(overflow, `${name} at ${width} px scrolls sideways`).toBeLessThanOrEqual(0)
    const clipped = await part.evaluate(root =>
      [...root.querySelectorAll<HTMLElement>('p, li, span')]
        .filter(
          el =>
            !el.classList.contains('sr-only') &&
            el.scrollWidth > el.clientWidth + 1 &&
            getComputedStyle(el).overflow !== 'visible',
        )
        .map(el => el.textContent),
    )
    expect(clipped, `${name} at ${width} px cuts text off`).toEqual([])
    // A time range or a value kept whole never runs past the fit line's right edge.
    const spill = await part.evaluate(root =>
      [...root.querySelectorAll<HTMLElement>('[data-testid="burn-fit"]')].flatMap(line => {
        const right = line.getBoundingClientRect().right
        return [...line.querySelectorAll('span')]
          .filter(span => span.getBoundingClientRect().right > right + 0.5)
          .map(span => span.textContent)
      }),
    )
    expect(spill, `${name} at ${width} px spills past the fit line`).toEqual([])
    // Every time range in it is kept whole: its dash never ends a line.
    const loose = await part.evaluate(root =>
      [...root.querySelectorAll<HTMLElement>('[data-testid="burn-fit"]')].flatMap(line => {
        const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT)
        const found: string[] = []
        while (walker.nextNode()) {
          const text = walker.currentNode
          const { whiteSpace } = getComputedStyle(text.parentElement!)
          if (text.textContent!.includes('–') && whiteSpace !== 'nowrap') found.push(line.innerText)
        }
        return found
      }),
    )
    expect(loose, `${name}: a time range that can break at its dash`).toEqual([])
  }
}

/** The description a prefilled Google Calendar link carries. */
async function linkDetails(link: Locator): Promise<string> {
  return new URL((await link.getAttribute('href')) ?? '').searchParams.get('details') ?? ''
}

for (const lang of ['en', 'es'] as const) {
  const words = LANGUAGES[lang]
  test.describe(`in ${lang}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(language => {
        try {
          window.localStorage.setItem('solara_language', language)
        } catch {}
      }, lang)
    })

    test('each activity card and the hero say whether the plan fits the burn time', async ({
      page,
    }, t) => {
      const capture = await preparePage(page, t)
      await page.goto('/harness/?screen=dashboard')
      await expect(page.getByTestId(HARNESS_MARKER)).toBeVisible()
      await expect(page.locator('html')).toHaveAttribute('lang', lang)
      const card = (id: string) =>
        page.locator(`[data-testid="activity-card"][data-activity="${id}"]`)
      const fit = (id: string) => card(id).getByTestId('recommended-slot').getByTestId('burn-fit')

      await expect(fit('run')).toHaveAttribute('data-verdict', 'sunscreen')
      await expect(fit('run')).toHaveText(words.runFair)
      // One burn time on the card: its row reads the slot's UV, as the fit line does.
      await expect(card('run')).toContainText(words.burnRow)
      await expect(card('run')).not.toContainText(lang === 'en' ? 'about\u00a038' : 'unos\u00a038')
      await expect(fit('hike')).toHaveAttribute('data-verdict', 'too-long')
      await expect(fit('hike')).toHaveText(words.tooLong)
      await expect(fit('tennis')).toHaveAttribute('data-verdict', 'fits')
      await expect(fit('tennis')).toHaveText(words.fits)
      // Item 50's separate warning is gone: one fit line per card.
      for (const id of ['run', 'hike', 'tennis']) {
        await expect(card(id).getByTestId('burn-fit')).toHaveCount(1)
      }
      await expect(page.getByTestId('burn-time-warning')).toHaveCount(0)

      // The hero speaks only when its slot needs sunscreen or is too long.
      const hero = page.getByTestId('hero-slot')
      const heroFit = hero.getByTestId('burn-fit')
      const heroActivity = await hero.getAttribute('data-activity')
      const verdict = await card(heroActivity!).getByTestId('burn-fit').getAttribute('data-verdict')
      if (verdict === 'fits') await expect(heroFit).toHaveCount(0)
      else await expect(heroFit).toHaveAttribute('data-verdict', verdict!)

      await atEachWidth(
        page,
        t,
        `fit-cards-${lang}`,
        page.getByTestId('activity-card').first().locator('..'),
      )
      for (const id of ['run', 'hike', 'tennis']) {
        await atEachWidth(page, t, `fit-card-${id}-${lang}`, card(id))
      }
      await atEachWidth(page, t, `fit-hero-${lang}`, hero)
      await captureScreen(page, t, capture, { name: `burn-fit-${lang}`, fullPage: true })
    })

    test('in a group, the most sensitive skin decides the fit', async ({ page }, t) => {
      const capture = await preparePage(page, t)
      await page.goto('/harness/?screen=dashboard&group=on')
      await expect(page.getByTestId(HARNESS_MARKER)).toBeVisible()
      const run = page.locator('[data-testid="activity-card"][data-activity="run"]')
      const fit = run.getByTestId('recommended-slot').getByTestId('burn-fit')
      // Maya's very fair skin burns in about 30 min at the slot's UV: sunscreen makes it fit,
      // and the card's sunscreen row says how much.
      await expect(fit).toHaveAttribute('data-verdict', 'sunscreen')
      await expect(fit).toHaveText(words.runGroup)
      await atEachWidth(page, t, `fit-card-run-group-${lang}`, run)
      await captureScreen(page, t, capture, { name: `burn-fit-group-${lang}`, fullPage: true })
    })

    test('the advice line and the sunscreen guidance name the gear for the UV level', async ({
      page,
    }, t) => {
      const capture = await preparePage(page, t)
      await page.goto('/harness/?screen=dashboard')
      await expect(page.getByTestId(HARNESS_MARKER)).toBeVisible()
      const briefing = page.getByTestId('daily-briefing')
      // The harness day reaches Extreme: shade around midday, and the gear from moderate.
      await expect(briefing.locator('[data-line="tip"]')).toHaveText(words.advice)
      const timer = page.getByRole('region', { name: words.timer })
      await timer.getByText(words.howMuch).click()
      await expect(timer).toContainText(words.gear)
      await atEachWidth(page, t, `fit-briefing-${lang}`, briefing)
      await atEachWidth(page, t, `fit-guide-${lang}`, timer)
      await captureScreen(page, t, capture, { name: `sun-gear-${lang}`, fullPage: true })
    })

    test('the week plan and its calendar exports say when the activity is too long', async ({
      page,
    }, t) => {
      const capture = await preparePage(page, t)
      // With Google Calendar connected, so each row also has its Book button.
      await page.goto('/harness/?screen=dashboard&scheduled=synced')
      await expect(page.getByTestId(HARNESS_MARKER)).toBeVisible()
      const plan = page.getByTestId('plan-ahead')
      const row = (id: string) =>
        plan.locator(`[data-testid="plan-ahead-row"][data-activity="${id}"]`)
      await expect(row('hike').getByTestId('burn-fit')).toHaveText(words.tooLong)
      for (const id of ['run', 'tennis', 'garden']) {
        await expect(row(id)).toBeVisible()
        await expect(row(id).getByTestId('burn-fit')).toHaveCount(0)
      }
      const warning = await row('hike').getByTestId('burn-fit').innerText()
      await atEachWidth(page, t, `fit-plan-${lang}`, plan)
      // The .ics file: folded lines joined, one event per activity.
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        plan.getByRole('button', { name: /\.ics/ }).click(),
      ])
      const events = readFileSync(await download.path(), 'utf8')
        .replace(/\r\n /g, '')
        .split('BEGIN:VEVENT')
        .slice(1)
      expect(events).toHaveLength(4)
      for (const event of events) {
        expect(event.includes(warning), event).toBe(event.includes('Hiking'))
      }
      await captureScreen(page, t, capture, { name: `burn-fit-plan-${lang}`, fullPage: true })

      // Even the longest time stays clear of the UV badge beside it, whatever the width.
      const times = plan.getByTestId('plan-ahead-when')
      await times.evaluateAll((lines, longest) => {
        for (const line of lines) line.lastElementChild!.textContent = longest
      }, words.longestTime)
      for (const width of mobile(t) ? [320, 346, 383, 414, 430, 447] : [640, 1040, 1090, 1280]) {
        await page.setViewportSize({ width, height: 844 })
        const covered = await times.evaluateAll(lines =>
          lines.flatMap(line => {
            const badge = line.parentElement!.nextElementSibling!.getBoundingClientRect()
            return [...line.querySelectorAll('span')]
              .filter(part => {
                const box = part.getBoundingClientRect()
                return (
                  box.right > badge.left &&
                  box.left < badge.right &&
                  box.bottom > badge.top &&
                  box.top < badge.bottom
                )
              })
              .map(part => part.textContent)
          }),
        )
        expect(covered, `times under the UV badge at ${width} px`).toEqual([])
      }
    })

    test('a window on a card says when its calendar button adds a time that is too long', async ({
      page,
    }, t) => {
      const capture = await preparePage(page, t)
      await page.goto('/harness/?screen=dashboard')
      await expect(page.getByTestId(HARNESS_MARKER)).toBeVisible()
      await page.getByRole('button', { name: words.tomorrow, exact: true }).click()
      const card = page.locator('[data-testid="activity-card"][data-activity="hike"]')
      const row = (from: number) =>
        card.locator(`[data-testid="activity-window"][data-from="${from}"]`)
      // Tomorrow's 6am slot fits with sunscreen; the evening window's button starts at 4pm.
      await expect(card.getByTestId('recommended-slot').getByTestId('burn-fit')).toHaveAttribute(
        'data-verdict',
        'sunscreen',
      )
      await expect(row(6).getByTestId('burn-fit')).toHaveCount(0)
      await expect(row(16).getByTestId('burn-fit')).toHaveText(words.atFour)
      const link = row(16).locator('a[href*="calendar.google.com"]')
      const warning = await row(16).getByTestId('burn-fit').innerText()
      expect((await linkDetails(link)).split('\n')[0]).toBe(warning)
      await atEachWidth(page, t, `fit-windows-${lang}`, card)
      await captureScreen(page, t, capture, {
        name: `burn-fit-windows-${lang}`,
        fullPage: true,
        audit: '[data-testid="activity-card"]',
      })
    })

    test('a booked activity is judged at its own time, and while it is being moved', async ({
      page,
    }, t) => {
      const capture = await preparePage(page, t)
      // Hiking is on the calendar tomorrow from 4pm to 6pm, where it is too long.
      await page.goto('/harness/?screen=dashboard&scheduled=synced&activities=hike')
      await expect(page.getByTestId(HARNESS_MARKER)).toBeVisible()
      await page.getByRole('button', { name: words.tomorrow, exact: true }).click()
      const card = page.getByTestId('activity-card')
      const booked = card.getByTestId('scheduled-card-row')
      const slot = card.getByTestId('recommended-slot')
      await expect(booked.getByTestId('burn-fit')).toHaveText(words.tooLong)
      await expect(slot.getByTestId('burn-fit')).toHaveAttribute('data-verdict', 'sunscreen')
      // Said once: not again by the window it is in, whose button would add the same time.
      await expect(card.getByTestId('burn-fit')).toHaveCount(2)
      await atEachWidth(page, t, `fit-booked-card-${lang}`, card)

      await booked.getByRole('button').click()
      const sheet = page.getByTestId('scheduled-sheet')
      const said = sheet.getByTestId('burn-fit')
      await expect(said).toHaveText(words.tooLong)
      await atEachWidth(page, t, `fit-booked-sheet-${lang}`, sheet)
      await sheet.getByRole('button', { name: words.changeTime }).click()
      const start = sheet.getByRole('combobox')
      await expect(said).toHaveText(words.tooLong)
      await start.selectOption('6')
      await expect(said).toHaveCount(0)
      await start.selectOption('7.75')
      await expect(said).toHaveText(words.move)
      await atEachWidth(page, t, `fit-change-time-${lang}`, sheet)
      await captureScreen(page, t, capture, {
        name: `burn-fit-change-time-${lang}`,
        fullPage: false,
        audit: '[data-testid="scheduled-sheet"]',
      })

      // Moved over the recommended slot, it takes its place, with its own verdict.
      await sheet.getByRole('button', { name: words.saveTime }).click()
      await expect(start).toHaveCount(0)
      await expect(said).toHaveText(words.move)
      await page.keyboard.press('Escape')
      await expect(sheet).toHaveCount(0)
      await expect(slot).toHaveCount(0)
      await expect(booked.getByTestId('burn-fit')).toHaveText(words.move)
      await expect(card.locator('[data-testid="burn-fit"][data-verdict="sunscreen"]')).toHaveCount(
        0,
      )
      await atEachWidth(page, t, `fit-moved-card-${lang}`, card)
    })

    test('a window says so where a shorter booking of the activity fits', async ({ page }, t) => {
      await preparePage(page, t)
      await page.goto('/harness/?screen=dashboard&scheduled=synced&activities=hike')
      await expect(page.getByTestId(HARNESS_MARKER)).toBeVisible()
      await page.getByRole('button', { name: words.tomorrow, exact: true }).click()
      const card = page.getByTestId('activity-card')
      const booked = card.getByTestId('scheduled-card-row')
      const morning = card.locator('[data-testid="activity-window"][data-from="6"]')
      // The booked 2 h are moved to 6am, where they fit with sunscreen.
      await booked.getByRole('button').click()
      const sheet = page.getByTestId('scheduled-sheet')
      await sheet.getByRole('button', { name: words.changeTime }).click()
      await sheet.getByRole('combobox').selectOption('6')
      await sheet.getByRole('button', { name: words.saveTime }).click()
      await expect(sheet.getByRole('combobox')).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(booked.getByTestId('burn-fit')).toHaveAttribute('data-verdict', 'sunscreen')
      await expect(morning.getByTestId('burn-fit')).toHaveCount(0)
      // Then hiking takes 4 h: the window's button would add 6am to 10am, which is too long.
      await card.getByRole('button', { name: words.edit }).click()
      const edit = page.getByRole('dialog')
      await edit.getByRole('spinbutton', { name: words.duration }).fill('240')
      await edit.getByRole('button', { name: words.save }).click()
      await expect(edit).toHaveCount(0)
      await expect(booked.getByTestId('burn-fit')).toHaveAttribute('data-verdict', 'sunscreen')
      await expect(morning.getByTestId('burn-fit')).toHaveText(words.sixToTen)
      await atEachWidth(page, t, `fit-shorter-booking-${lang}`, card)
    })

    test("the calendar's windows and the prefilled calendar links say it too", async ({
      page,
    }, t) => {
      const capture = await preparePage(page, t)
      await page.goto('/harness/?screen=dashboard')
      await expect(page.getByTestId(HARNESS_MARKER)).toBeVisible()
      const card = (id: string) =>
        page.locator(`[data-testid="activity-card"][data-activity="${id}"]`)
      const cardLink = (id: string) =>
        card(id).getByTestId('recommended-slot').locator('a[href*="calendar.google.com"]')
      const warning = await card('hike').getByTestId('burn-fit').innerText()
      expect(await linkDetails(cardLink('hike'))).toContain(warning)
      expect(await linkDetails(cardLink('tennis'))).not.toMatch(/SPF|FPS/)

      await page.goto('/harness/?screen=calendar')
      const today = page.getByTestId('calendar-day-column').first()
      const open = async (name: string) => {
        await today.locator(`[data-testid="calendar-chip"][title^="${name}"]`).first().click()
        return page.getByTestId('calendar-sheet')
      }
      // Hiking is too long somewhere in its 4pm to 8pm window: no "anywhere in this range".
      const sheet = await open('Hiking')
      const link = sheet.locator('a[href*="calendar.google.com"]')
      await expect(sheet.getByTestId('burn-fit')).toHaveText(words.tooLong)
      await expect(sheet).not.toContainText(words.anywhere)
      expect(await linkDetails(link)).toContain(warning)
      expect(await linkDetails(link)).not.toContain(words.inRange)
      await atEachWidth(page, t, `fit-calendar-${lang}`, sheet)
      await captureScreen(page, t, capture, { name: `burn-fit-calendar-${lang}`, fullPage: false })
      await page.keyboard.press('Escape')
      await expect(sheet).toBeHidden()
      // Running fits anywhere in its own.
      await open('Running')
      await expect(sheet).toContainText(words.anywhere)
      await expect(sheet.getByTestId('burn-fit')).toHaveCount(0)
      expect(await linkDetails(link)).toContain(words.inRange)
    })

    test("the calendar's window judges the time its button books, and names it", async ({
      page,
    }, t) => {
      const capture = await preparePage(page, t)
      await page.goto('/harness/?screen=calendar&scheduled=synced')
      await expect(page.getByTestId(HARNESS_MARKER)).toBeVisible()
      const today = page.getByTestId('calendar-day-column').first()
      const sheet = page.getByTestId('calendar-sheet')
      const said = sheet.getByTestId('burn-fit')
      const open = (name: string) =>
        today.locator(`[data-testid="calendar-chip"][title^="${name}"]`).first().click()
      // Tennis is too long at the start of its window but is booked at its end, where it fits.
      await open('Tennis')
      await expect(sheet).toContainText(words.pickedSeven)
      await expect(sheet).not.toContainText(words.anywhere)
      await expect(said).toHaveCount(0)
      await atEachWidth(page, t, `fit-calendar-booking-fits-${lang}`, sheet)
      await page.keyboard.press('Escape')
      await expect(sheet).toBeHidden()

      await open('Hiking')
      await expect(sheet).toContainText(words.pickedFour)
      await expect(sheet).not.toContainText('..')
      await expect(said).toHaveText(words.tooLong)
      const warning = await said.innerText()
      await atEachWidth(page, t, `fit-calendar-booking-${lang}`, sheet)
      await captureScreen(page, t, capture, {
        name: `burn-fit-calendar-booking-${lang}`,
        fullPage: false,
        audit: '[data-testid="calendar-sheet"]',
      })
      // Booked there, the event's own sheet says the same.
      await sheet.getByRole('button', { name: words.add }).click()
      await expect(sheet).toBeHidden()
      const event = today.locator('[data-testid="calendar-scheduled"][data-from="16"]')
      await expect(event).toHaveAttribute('data-to', '18')
      await event.click()
      await expect(page.getByTestId('scheduled-sheet').getByTestId('burn-fit')).toHaveText(warning)
    })

    test("once today's windows have passed, the next slot says it too", async ({ page }, t) => {
      // 6:30pm: 2 hours of Hiking no longer fit today. Planned for the sunniest time, it goes
      // to 9am tomorrow, where it is too long; from 6am to 8am it fits.
      const capture = await preparePage(page, t, undefined, { at: HARNESS_NOW_MS + 8 * 3_600_000 })
      await page.goto('/harness/?screen=dashboard&activities=hike')
      await expect(page.getByTestId(HARNESS_MARKER)).toBeVisible()
      const hero = page.getByTestId('hero-empty')
      const card = page.getByTestId('activity-card')
      await expect(hero).toBeVisible()
      await expect(hero.getByTestId('burn-fit')).toHaveCount(0)
      await expect(card.getByTestId('burn-fit')).toHaveCount(0)
      await card.getByRole('button', { name: words.edit }).click()
      const edit = page.getByRole('dialog')
      await edit.getByRole('button', { name: words.sunniest, exact: true }).click()
      await edit.getByRole('button', { name: words.save }).click()
      await expect(edit).toHaveCount(0)
      await expect(hero.getByTestId('burn-fit')).toHaveText(words.move)
      await expect(card.getByTestId('burn-fit')).toHaveText(words.move)
      await atEachWidth(page, t, `fit-next-hero-${lang}`, hero)
      await atEachWidth(page, t, `fit-next-card-${lang}`, card)
      await captureScreen(page, t, capture, { name: `burn-fit-next-${lang}`, fullPage: true })
    })
  })
}
