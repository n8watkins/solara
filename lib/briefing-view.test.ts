import { describe, expect, it } from 'vitest'
import { briefActivities } from '@solara/core/briefing-activities'
import type { Activity, HourlyForecast, WeatherResponse } from './types'
import { briefingView, type BriefingViewInput } from './briefing-view'
import { formatClockTime } from './units'

const UV = [0, 0.6, 2, 3.9, 6, 8, 9.5, 10.3, 10, 9.3, 7.7, 5.5, 3.1, 1.1, 0]
const hours = (scale = 1): HourlyForecast[] =>
  UV.map((uv, i) => ({
    hour: 6 + i,
    uv: Math.round(uv * scale * 10) / 10,
    tempC: 20,
    condition: 'Clear',
  }))

const weather = {
  now: { date: '2026-06-15', hour: 10, minute: 30 },
  today: hours(),
  tomorrow: hours(0.9),
  forecast: [],
} as unknown as Pick<WeatherResponse, 'now' | 'today' | 'tomorrow' | 'forecast'>

const run = { id: 'run', name: 'Running', icon: '🏃', durationMins: 45, maxUV: 4 } as Activity

function view(overrides: Partial<BriefingViewInput> = {}) {
  return briefingView({
    weather,
    selectedDay: null,
    nowHour: 10.5,
    todayOver: false,
    activities: [run],
    skinType: 'fair',
    laterDaysVisible: true,
    city: 'Los Angeles',
    formatTime: h => formatClockTime(h),
    briefActivities,
    ...overrides,
  })
}

describe('briefingView', () => {
  it('briefs the rest of today by day', () => {
    const v = view()
    expect(v.heading).toBe('Today at a glance')
    expect(v.briefing.date).toBe('2026-06-15')
    expect(v.briefing.lines.window).toBe('Lowest-UV window: Running 6pm–8pm')
    expect(v.locked).toBe(false)
    expect(v.shareText).toMatch(
      /^Today in Los Angeles: UV peaks at 10.3 \(Very high\) around 2pm\./,
    )
  })

  it("tells the day's low-UV hours while the activity planning has not loaded", () => {
    const v = view({ briefActivities: null })
    expect(v.briefing.lines).toEqual(view({ activities: [] }).briefing.lines)
    expect(v.briefing.window?.activity).toBeNull()
    // Everything else is already the same as with it.
    const planned = view().briefing.lines
    expect(v.briefing.lines).toEqual({
      ...planned,
      window: v.briefing.lines.window,
      fit: null,
    })
  })

  it('briefs tomorrow after dark', () => {
    const v = view({ nowHour: 21.5, todayOver: true })
    expect(v.heading).toBe('Tomorrow at a glance')
    expect(v.briefing.date).toBe('2026-06-16')
    expect(v.briefing.lines.peak).toBe('UV peaks at 9.3 (Very high) around 2pm')
    expect(v.shareText).toMatch(/^Tomorrow in Los Angeles: /)
  })

  it('offers sign-in instead of tomorrow on the guest plan', () => {
    expect(view({ nowHour: 21.5, todayOver: true, laterDaysVisible: false }).locked).toBe(true)
    // By day a guest sees today in full.
    expect(view({ laterDaysVisible: false }).locked).toBe(false)
  })

  it('briefs a picked later day as a whole day', () => {
    const v = view({
      selectedDay: { dateStr: '2026-06-17', label: 'Wed, Jun 17', hourly: hours(0.5) },
    })
    expect(v.heading).toBe('Wed, Jun 17 at a glance')
    expect(v.briefing.peak?.passed).toBe(false)
    expect(v.briefing.lines.window).toBe('Lowest-UV window: Running 6am–12pm')
  })

  it('keeps briefing today until sunset, though no UV is left (the hero agrees)', () => {
    // 8:10pm: UV is 0 from 8pm, but the sun is still up; today is not over yet.
    const v = view({ nowHour: 20.17, todayOver: false })
    expect(v.heading).toBe('Today at a glance')
    expect(v.briefing.lines.window).toBe('No lower-UV window left for Running')
    expect(view({ nowHour: 20.17, todayOver: true }).heading).toBe('Tomorrow at a glance')
  })

  it("keeps windows inside the day's daylight", () => {
    // Sunrise 7:09am and sunset 6:04pm: the 6am start and the 6pm-8pm evening are dark.
    const daylight = { from: 7 + 10 / 60, to: 18 }
    const later = view({
      selectedDay: { dateStr: '2026-06-17', label: 'Wed, Jun 17', hourly: hours(0.5), daylight },
    })
    expect(later.briefing.lines.window).toBe('Lowest-UV window: Running 7:10am–12pm')
    const today = view({
      nowHour: 6.5,
      weather: { ...weather, forecast: [{ dateStr: '2026-06-15', daylight }] },
    } as unknown as Partial<BriefingViewInput>)
    expect(today.briefing.lines.window).toBe('Lowest-UV window: Running 7:10am–10am')
  })

  it('leaves the place out of the share text when it is unknown', () => {
    expect(view({ city: '' }).shareText).toMatch(/^Today: /)
  })
})
