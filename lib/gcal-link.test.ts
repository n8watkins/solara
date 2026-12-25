import { describe, expect, it } from 'vitest'
import { withLocale } from '@solara/core/i18n'
import coreEs from '@solara/core/messages/es/core'
import { burnFitText } from '@solara/core/sunscreen'
import { slotFit } from '@solara/core/next-slot'
import activitiesEs from '@/messages/es/activities'
import { gcalLink } from '@/lib/weather'
import { gcalWindowLink } from '@/lib/calendar'
import { slotAdvice } from '@/lib/slot-advice'
import type { Activity } from '@/lib/types'

function dates(url: string): string {
  return new URL(url).searchParams.get('dates') ?? ''
}
const details = (url: string) => new URL(url).searchParams.get('details') ?? ''

const run: Activity = {
  id: 'run',
  name: 'Running',
  icon: '🏃',
  durationMins: 45,
  maxUV: 4,
  sunscreen: false,
}
const ADVICE = 'What the card says.'

// Links are built from the forecast location's date and zone, never the device's:
// 10:30 on 2026-06-15 in Los Angeles is 17:30 UTC wherever the browser runs.
describe('gcalLink', () => {
  it('keeps a fractional start instead of truncating it to the hour', () => {
    const slot = { from: 10.5, to: 12 }
    const url = gcalLink('Run', slot, 45, '2026-06-15', 'America/Los_Angeles', ADVICE)
    expect(dates(url)).toBe('20260615T173000Z/20260615T181500Z')
  })

  it("leads its details with the card's advice", () => {
    const slot = { from: 10.5, to: 12 }
    const url = gcalLink('Run', slot, 45, '2026-06-15', 'America/Los_Angeles', ADVICE)
    expect(details(url)).toMatch(/^What the card says\.\nForecast-based lower-UV planning estimate/)
  })

  it('handles whole hours, quarter hours and other zones', () => {
    expect(
      dates(gcalLink('Run', { from: 18, to: 20 }, 60, '2026-06-15', 'America/Los_Angeles', ADVICE)),
    ).toBe('20260616T010000Z/20260616T020000Z')
    expect(
      dates(gcalLink('Hike', { from: 6.75, to: 9 }, 120, '2026-06-17', 'Asia/Tokyo', ADVICE)),
    ).toBe('20260616T214500Z/20260616T234500Z')
  })
})

describe('gcalWindowLink', () => {
  it('spans the whole window in the location zone, minutes included', () => {
    const url = gcalWindowLink(
      run,
      { from: 10 + 35 / 60, to: 13, peakUV: 3 },
      '2026-06-15',
      'America/Los_Angeles',
      ADVICE,
    )
    expect(dates(url)).toBe('20260615T173500Z/20260615T200000Z')
    expect(details(url)).toContain('from 10:35am to 1pm')
    expect(details(url)).toMatch(/not medical advice\.\nWhat the card says\.$/)
  })

  it("names the planning limit's SPF only without a slot's advice", () => {
    const window = { from: 10, to: 13, peakUV: 3 }
    const hike = { ...run, sunscreen: true, maxUV: 8 }
    const said = (advice: string | null) =>
      details(gcalWindowLink(hike, window, '2026-06-15', 'America/Los_Angeles', advice))
    expect(said(null)).toMatch(/to 1pm assuming SPF 30\+\. .*not medical advice\.$/)
    expect(said(ADVICE)).toMatch(/to 1pm\. .*\nWhat the card says\.$/)
  })

  it('has one period after the end of the window, also in Spanish ("a 1 p.m.")', () => {
    const window = { from: 10, to: 13, peakUV: 3 }
    for (const advice of [ADVICE, null]) {
      for (const sunscreen of [true, false]) {
        const text = withLocale('es', { activities: activitiesEs, core: coreEs }, () =>
          details(
            gcalWindowLink(
              { ...run, sunscreen },
              window,
              '2026-06-15',
              'America/Los_Angeles',
              advice,
            ),
          ),
        )
        expect(text).toMatch(
          sunscreen && !advice
            ? /de 10\sa\.m\. a 1\sp\.m\., suponiendo FPS\s30\+\. Programa/
            : /de 10\sa\.m\. a 1\sp\.m\. Programa/,
        )
      }
    }
  })
})

describe('slotAdvice', () => {
  const hourly = [16, 17, 18, 19].map(hour => ({
    hour,
    uv: hour === 16 ? 8 : 1.3,
    tempC: 21,
    condition: 'Clear',
  }))

  it("is the card's sentence for that start, and names it", () => {
    const tennis = { ...run, durationMins: 60, sunscreen: true }
    for (const start of [16, 17.5]) {
      const card = burnFitText(slotFit(hourly, tennis, { start, end: start + 1 }, 'fair'))
      expect(slotAdvice(hourly, tennis, start, 'fair')).toBe(
        `${card} This is for a start at ${start === 16 ? '4pm' : '5:30pm'}. At another time you may need more protection.`,
      )
    }
    expect(slotAdvice(hourly, tennis, 16, 'fair')).toMatch(/^Too long even with SPF\s50\+/)
    expect(slotAdvice(hourly, tennis, 17.5, 'fair')).toMatch(/^Fits without sunscreen/)
  })
})
