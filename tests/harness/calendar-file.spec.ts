import { readFileSync } from 'node:fs'
import { expect, test, type Locator } from '@playwright/test'
import { preparePage } from './capture'
import { HARNESS_MARKER } from './fixtures'

// An exported event is read in a calendar app, without the activity's card, so it repeats
// the card's sunscreen advice (ROADMAP item 63, lib/event-description.ts). It used to say
// "Planned for no sunscreen." for a run whose card asks for SPF 50+.

const escaped = (text: string | null) => (text ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The events of a calendar file, unfolded and unescaped, as a calendar app reads them. */
function eventsIn(file: string): string[] {
  return file
    .replace(/\r\n /g, '')
    .replace(/\\n/g, '\n')
    .replace(/\\([,;\\])/g, '$1')
    .split('BEGIN:VEVENT')
    .slice(1)
}

for (const lang of ['en', 'es'] as const) {
  test(`exported events repeat their cards' sunscreen advice, in ${lang}`, async ({ page }, t) => {
    test.skip(t.project.name !== 'desktop-light', 'words only')
    await page.addInitScript(language => {
      try {
        window.localStorage.setItem('solara_language', language)
      } catch {}
    }, lang)
    const capture = await preparePage(page, t)
    await page.goto('/harness/?screen=dashboard')
    await expect(page.getByTestId(HARNESS_MARKER)).toBeVisible()
    await expect(page.locator('html')).toHaveAttribute('lang', lang)

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('plan-ahead').getByRole('button', { name: '.ics' }).click(),
    ])
    const events = eventsIn(readFileSync(await download.path(), 'utf8'))

    // One that needs sunscreen, one that is too long even with it, and one that needs none.
    for (const [id, name, verdict] of [
      ['run', 'Running', 'sunscreen'],
      ['hike', 'Hiking', 'too-long'],
      ['tennis', 'Tennis', 'fits'],
    ] as const) {
      const card = page.locator(`[data-testid="activity-card"][data-activity="${id}"]`)
      const advice = card.getByTestId('burn-fit')
      await expect(advice).toHaveAttribute('data-verdict', verdict)
      const event = events.find(text => text.includes(name))
      // The next line names the start it is for, or every start it holds for.
      const starts =
        lang === 'en' ? '(This is for a start|Flexible: ).*' : '(Esto vale si|Flexible: ).*'
      expect(event, name).toMatch(
        new RegExp(`\\n${escaped(await advice.textContent())}\\n${starts}\\n`),
      )
    }
    // Tennis is planned with sunscreen for UV up to 10, so its window opens at 4pm, at UV 8.
    // At 7pm it needs none, and the event says so of that start only: it once added
    // "Flexible: start anytime 4pm–7pm".
    const tennis = events.find(text => text.includes('Tennis'))
    expect(tennis).toMatch(
      lang === 'en'
        ? /Fits without sunscreen: .*\nThis is for a start at 7pm\./
        : /Puedes hacerlo sin protector solar: .*\nEsto vale si empiezas a las 7\sp\.m\./,
    )
    expect(capture.pageErrors).toEqual([])
  })

  test(`the links that fill in a Google Calendar event give its advice, in ${lang}`, async ({
    page,
  }, t) => {
    // What Solara offers without a connected Google account, so what most people use.
    test.skip(t.project.name !== 'desktop-light', 'words only')
    await page.addInitScript(language => {
      try {
        window.localStorage.setItem('solara_language', language)
      } catch {}
    }, lang)
    const capture = await preparePage(page, t)
    const details = async (link: Locator) =>
      new URL((await link.getAttribute('href'))!).searchParams.get('details')
    const start = lang === 'en' ? 'This is for a start at ' : 'Esto vale si empiezas a la'
    const google = 'a[href*="calendar.google.com"]'

    await page.goto('/harness/?screen=dashboard')
    await expect(page.getByTestId(HARNESS_MARKER)).toBeVisible()
    for (const id of ['run', 'hike', 'tennis']) {
      const card = page.locator(`[data-testid="activity-card"][data-activity="${id}"]`)
      const advice = await card.getByTestId('burn-fit').textContent()
      const link = card.getByTestId('recommended-slot').locator(google)
      expect(await details(link), id).toMatch(new RegExp(`^${escaped(advice)} ${start}`))
    }

    // The Calendar view's link covers a whole window. It said "assuming SPF 30+" of a hike
    // that is too long even with SPF 50+.
    await page.goto('/harness/?screen=calendar')
    await page
      .getByRole('button', { name: /^Hiking,/ })
      .first()
      .click()
    const sheet = await details(page.getByTestId('calendar-sheet').locator(google))
    expect(sheet).toMatch(
      lang === 'en'
        ? /\nToo long even with SPF\s50\+ .* This is for a start at \S+\. At another time/
        : /\nDura demasiado aun con FPS\s50\+ .* Esto vale si empiezas a las? .* A otra hora/,
    )
    // In Spanish the window ends in "p.m.", whose period ends the sentence too.
    expect(sheet).not.toContain('..')
    expect(capture.pageErrors).toEqual([])
  })
}
