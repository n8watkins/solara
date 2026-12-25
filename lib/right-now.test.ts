import { describe, expect, it } from 'vitest'
import { rightNowView, type RightNowInput } from './right-now'
import type { HourlyForecast } from './types'

// The answer at the top of the dashboard in each state it covers. The day: UV rises from
// 7am, passes 3 around 9am, 8 around noon and falls back below 3 around 5pm.
const UV: Record<number, number> = {
  7: 0.6,
  8: 1.8,
  9: 3.6,
  10: 5.4,
  11: 7.2,
  12: 9,
  13: 9.4,
  14: 8.4,
  15: 6.2,
  16: 4,
  17: 2,
  18: 0.7,
}

const hours = (scale = 1, clearSky?: number): HourlyForecast[] =>
  Array.from({ length: 24 }, (_, hour) => {
    const uv = (UV[hour] ?? 0) * scale
    return {
      hour,
      uv,
      tempC: 20,
      condition: 'Clear',
      ...(clearSky && { clearSkyUV: uv * clearSky }),
    }
  })

const clock = (h: number) => `${Math.floor(h) % 12 || 12}${h < 12 ? 'am' : 'pm'}`

function at(hour: number, over: Partial<RightNowInput> & { uv?: number; old?: boolean } = {}) {
  const { uv, old, ...input } = over
  const hourly = input.hourly ?? hours()
  return rightNowView({
    weather: {
      now: { date: '2026-06-15', hour, minute: 0 },
      current: {
        uv: uv ?? hourly[hour]!.uv,
        tempC: 20,
        condition: 'Clear',
        ...(old && { forecast: true }),
      },
    },
    hourly,
    daylight: { from: 6, to: 20 },
    nowHour: hour,
    dayLabel: 'Today',
    peak: { uv: 9.4, hour: 13 },
    sunDown: null,
    skinType: 'fair',
    formatHour: clock,
    formatTime: clock,
    ...input,
  } as RightNowInput)
}

describe('rightNowView', () => {
  it('low UV: fine to go out, and when protection starts', () => {
    const view = at(8)
    expect(view.state).toBe('low')
    expect(view.uv).toEqual({ value: 1.8, label: 'UV now' })
    expect(view.headline).toBe('Fine to go out')
    expect(view.protection).toMatch(
      /^Most people need no sunscreen until about \d+am, when UV reaches 3\.$/,
    )
    expect(view.time).toMatch(/^Without protection, fair skin can burn in about .+\.$/)
  })

  it('low UV late in the day: low for the rest of it', () => {
    const view = at(18)
    expect(view.state).toBe('low')
    expect(view.protection).toBe(
      'Most people need no sunscreen: UV stays low for the rest of the day.',
    )
  })

  it('UV too low to burn: gives no time', () => {
    expect(at(18, { uv: 0.2 }).time).toBe('The UV is too low to burn.')
  })

  it('UV 3 to 7: fine with protection, until when, and the SPF of the day', () => {
    const view = at(10)
    expect(view.state).toBe('protect')
    expect(view.headline).toBe('Fine to go out with sun protection')
    expect(view.protection).toMatch(
      /^Use SPF\u00a050\+, a shirt, a hat and sunglasses until about \d+pm\.$/,
    )
  })

  it('UV 8 and up: keep to the shade, until when, and protection outside it', () => {
    const view = at(13)
    expect(view.state).toBe('shade')
    expect(view.headline).toMatch(/^Keep to the shade until about \d+pm$/)
    expect(view.protection).toContain('SPF\u00a050+')
  })

  it('never says less than a live reading above the forecast', () => {
    const view = at(8, { uv: 8.2 })
    expect(view.state).toBe('shade')
    // The forecast names no end for it, so none is made up.
    expect(view.headline).toBe('Keep to the shade')
  })

  it('clouds: the clear sky decides the protection, the actual UV the burn time', () => {
    const cloudy = at(10, { hourly: hours(0.4, 2.5) })
    expect(cloudy.uv?.value).toBeCloseTo(2.16)
    expect(cloudy.state).toBe('protect')
    expect(cloudy.protection).toMatch(/^The sky can clear: use SPF/)
  })

  it('an old forecast is named by its hour and never said to be now', () => {
    for (const hour of [8, 10, 13]) {
      const view = at(hour, { old: true })
      expect(view.uv?.label).toBe(`UV at ${clock(hour)}`)
      expect(view.time).toMatch(/^By an older forecast, /)
      expect(JSON.stringify(view)).not.toMatch(/\bnow\b/)
    }
    expect(at(8, { old: true }).headline).toBe('Low UV expected at 8am')
  })

  it('no reading for the hour: says so and advises as for very high UV', () => {
    const view = rightNowView({
      ...({} as RightNowInput),
      weather: { now: { date: '2026-06-15', hour: 10, minute: 0 }, current: undefined } as never,
      hourly: hours(),
      daylight: null,
      nowHour: 10,
      dayLabel: 'Today',
      peak: { uv: 9.4, hour: 13 },
      sunDown: null,
      skinType: 'dark',
      formatHour: clock,
      formatTime: clock,
    })
    expect(view.state).toBe('unknown')
    expect(view.uv).toBeNull()
    expect(view.time).toBeNull()
    expect(view.protection).toContain('as if the UV were very high: SPF\u00a050+')
  })

  it('sun down: fine to go out, and when UV returns', () => {
    const view = at(21, {
      sunDown: { phase: 'after-sunset', uvReturns: null } as never,
    })
    expect(view.state).toBe('night')
    expect(view.headline).toBe('Fine to go out: the sun is down')
    expect(view.protection).toBeNull()
    expect(view.time).toBe('The UV is too low to burn.')
    expect(at(5, { sunDown: { phase: 'before-sunrise', uvReturns: null } as never }).headline).toBe(
      "Fine to go out: the sun isn't up yet",
    )
  })

  it('another day: by its peak, with its own hours, never as now', () => {
    const tomorrow = { nowHour: null, dayLabel: 'Tomorrow' }
    const high = at(10, tomorrow)
    expect(high.uv).toEqual({ value: 9.4, label: 'Peak UV' })
    expect(high.headline).toMatch(/^Tomorrow: keep to the shade from \d+[ap]m to \d+pm$/)
    expect(high.time).toMatch(/^At the peak, around 1pm, fair skin can burn in about /)
    expect(JSON.stringify(high)).not.toMatch(/\bnow\b/)

    const mild = at(10, { ...tomorrow, hourly: hours(0.6), peak: { uv: 5.6, hour: 13 } })
    expect(mild.headline).toBe('Tomorrow: go out with sun protection')
    expect(mild.protection).toMatch(/ from \d+am to \d+pm\.$/)

    const low = at(10, { ...tomorrow, hourly: hours(0.2), peak: { uv: 1.9, hour: 13 } })
    expect(low.state).toBe('low')
    expect(low.protection).toBe('Most people need no sunscreen: UV stays low all day.')
  })

  it('group mode: the most sensitive person, by name', () => {
    expect(at(10, { person: 'Sam' }).time).toMatch(/^Without protection, Sam can burn in about /)
  })
})
