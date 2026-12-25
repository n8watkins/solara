import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { preparePage } from './capture'
import { HARNESS_MARKER } from './fixtures'

// An exported event is read in a calendar app, without the activity's card, so it repeats
// the card's sunscreen advice (ROADMAP item 62, lib/event-description.ts). It used to say
// "Planned for no sunscreen." for a run whose card asks for SPF 50+.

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
      expect(event, name).toContain(`\n${await advice.textContent()}\n`)
    }
    expect(capture.pageErrors).toEqual([])
  })
}
