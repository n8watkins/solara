import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CURRENT_READING_MAX_AGE_MS,
  dayLabel,
  fetchForecast,
  forecastProxyBaseUrl,
  forecastView,
  mergeForecast,
  parseForecast,
  weatherLabel,
} from '@/lib/forecast'
import { addDays, zonedNow } from '@/lib/time'
import type { Location } from '@/lib/types'
import { withDeviceZones } from './test-zones'

const appCheck = vi.hoisted(() => ({ token: vi.fn() }))
vi.mock('@/lib/firebase', () => ({ appCheckToken: appCheck.token }))

const loc: Location = { lat: 34, lon: -118, city: 'LA', region: 'CA' }
const TZ = 'America/Los_Angeles'
const FIRST_DAY = '2026-06-15'
// 10:30 in Los Angeles on FIRST_DAY.
const NOW_MS = Date.parse('2026-06-15T10:30:00-07:00')

// A raw Open-Meteo payload for `days` days, 24 hours each, local to TZ.
function rawPayload(days: number, timezone: string | null = TZ) {
  const time: string[] = []
  const uv_index: number[] = []
  const temperature_2m: number[] = []
  const weathercode: number[] = []
  const cloudcover: number[] = []
  for (let d = 0; d < days; d++) {
    const ds = addDays(FIRST_DAY, d)
    for (let h = 0; h < 24; h++) {
      time.push(`${ds}T${String(h).padStart(2, '0')}:00`)
      // Labels carry the hour before's mean, so each parsed hour's uv == its hour.
      uv_index.push(Math.max(0, h - 1))
      temperature_2m.push(20.04) // stored as 20.0 °C
      weathercode.push(0)
      cloudcover.push(h * 4) // 0..92
    }
  }
  return {
    ...(timezone ? { timezone } : {}),
    current: { uv_index: 5, temperature_2m: 25, weathercode: 3 },
    hourly: { time, uv_index, temperature_2m, weathercode, cloudcover },
  }
}

describe('weatherLabel', () => {
  it('maps WMO codes to labels', () => {
    expect(weatherLabel(0)).toBe('Clear')
    expect(weatherLabel(2)).toBe('Partly cloudy')
    expect(weatherLabel(61)).toBe('Rainy')
    expect(weatherLabel(95)).toBe('Stormy')
  })
})

describe('parseForecast', () => {
  it('keeps only daytime hours 06–20, in Celsius, with cloudCover', () => {
    const r = parseForecast(rawPayload(2), { fetchedAt: NOW_MS })
    expect(r.timezone).toBe(TZ)
    expect(r.fetchedAt).toBe(NOW_MS)
    expect(r.days).toHaveLength(2)
    const hours = r.days[0]!.hourly.map(h => h.hour)
    expect(Math.min(...hours)).toBe(6)
    expect(Math.max(...hours)).toBe(20)
    const noon = r.days[0]!.hourly.find(h => h.hour === 12)!
    expect(noon.uv).toBe(12)
    expect(noon.tempC).toBe(20)
    expect(noon.cloudCover).toBe(48) // 12 * 4
    expect(r.current).toEqual({ uv: 5, tempC: 25, condition: 'Partly cloudy' })
  })

  it.each([
    // The value labelled 12:00 is the mean from 11:30 to 12:30 there.
    ['Asia/Kolkata', 5.5, 11.5],
    // Fetched at +11, before the clock went back to +10:30: 12:00 to 13:00 is half in the
    // value labelled 13:00, half in the one labelled 14:00.
    ['Australia/Lord_Howe', 11, 12.5],
  ])('gives each hour in %s its share of two values (core.hourlyValues)', (zone, offset, uv) => {
    const raw = { ...rawPayload(1, zone), utc_offset_seconds: offset * 3600 }
    const { days } = parseForecast(raw, { fetchedAt: NOW_MS })
    const day = days.find(d => d.dateStr === FIRST_DAY)!
    expect(day.hourly.find(h => h.hour === 12)!.uv).toBe(uv)
  })

  it("keeps the forecast proxy's earlier copy at its real age, marked stale", () => {
    const fetchedAt = new Date(NOW_MS - 50 * 60_000).toISOString()
    const stale = parseForecast({ ...rawPayload(2), stale: true, fetchedAt }, { fetchedAt: NOW_MS })
    expect(stale.stale).toBe(true)
    expect(stale.fetchedAt).toBe(NOW_MS - 50 * 60_000)
    // A copy that claims to be from the future is dated when it arrived.
    const future = new Date(NOW_MS + 60_000).toISOString()
    expect(
      parseForecast({ ...rawPayload(2), stale: true, fetchedAt: future }, { fetchedAt: NOW_MS })
        .fetchedAt,
    ).toBe(NOW_MS)
    // Without the marker, the forecast reads exactly as before.
    const fresh = parseForecast(rawPayload(2), { fetchedAt: NOW_MS })
    expect(Object.keys(fresh)).toEqual(['timezone', 'fetchedAt', 'current', 'days'])
    expect(parseForecast({ ...rawPayload(2), fetchedAt }, { fetchedAt: NOW_MS })).toEqual(fresh)
  })

  it("keeps the provider's time only when the device's clock was far ahead of it", () => {
    const HOUR = 3_600_000
    const payload = rawPayload(1)
    const current = { ...payload.current, time: '2026-06-15T07:00' }
    const raw = { ...payload, utc_offset_seconds: -7 * 3600, current }
    const providerTime = Date.parse('2026-06-15T07:00:00-07:00')
    for (const ahead of [HOUR + 60_000, 3 * HOUR, 48 * HOUR]) {
      const fetchedAt = providerTime + ahead
      expect(parseForecast(raw, { fetchedAt })).toMatchObject({ fetchedAt, providerTime })
    }
    // The reading itself can be an hour old on a right clock, and a clock can be slow.
    for (const ahead of [HOUR, 0, -3 * HOUR]) {
      const parsed = parseForecast(raw, { fetchedAt: providerTime + ahead })
      expect(parsed).not.toHaveProperty('providerTime')
    }
    // An answer that does not say when, and the proxy's earlier copy, which has its own time.
    const proxyTime = new Date(providerTime + HOUR / 2).toISOString()
    for (const answer of [
      payload,
      { ...raw, utc_offset_seconds: undefined },
      { ...raw, current: { ...current, time: 'soon' } },
      { ...raw, stale: true as const, fetchedAt: proxyTime },
    ]) {
      const parsed = parseForecast(answer, { fetchedAt: providerTime + 3 * HOUR })
      expect(parsed).not.toHaveProperty('providerTime')
    }
  })

  it('limits to `days`', () => {
    expect(parseForecast(rawPayload(10), { days: 3 }).days).toHaveLength(3)
  })

  it('uses the location zone when the response names none, else the device zone', () => {
    expect(parseForecast(rawPayload(1, null), { timeZone: 'Asia/Tokyo' }).timezone).toBe(
      'Asia/Tokyo',
    )
    expect(parseForecast(rawPayload(1, null), { timeZone: 'Not/AZone' }).timezone).toBe(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    )
  })

  it('omits cloudCover when the provider does not return it', () => {
    const raw = rawPayload(1)
    delete (raw.hourly as { cloudcover?: number[] }).cloudcover
    const r = parseForecast(raw, { days: 1 })
    expect(r.days[0]!.hourly[0]!.cloudCover).toBeUndefined()
  })

  it('keeps the clear-sky UV, never below the forecast UV', () => {
    const raw = rawPayload(1)
    const clear = raw.hourly.uv_index.map(uv => uv + 3)
    clear[9] = 1 // 8:00's (labelled 9:00), below the forecast's 8: the provider's rounding, not a real gap
    const r = parseForecast(
      { ...raw, hourly: { ...raw.hourly, uv_index_clear_sky: clear } },
      { days: 1 },
    )
    const at = (hour: number) => r.days[0]!.hourly.find(h => h.hour === hour)!
    expect(at(12).clearSkyUV).toBe(15)
    expect(at(8).clearSkyUV).toBe(8)
    // Without the series there is no clear-sky value.
    expect(parseForecast(raw, { days: 1 }).days[0]!.hourly[0]!.clearSkyUV).toBeUndefined()
  })

  it('keeps the chance of rain and the feels-like temperature, omitting unknown ones', () => {
    const raw = rawPayload(1)
    // The chance of rain is for the hour before its label, the temperature is at it.
    const rain = raw.hourly.uv_index.map((_, i) => (i === 11 ? null : i === 12 ? 104 : 40))
    const feels = raw.hourly.uv_index.map((_, i) => (i === 10 ? null : 30.04))
    const r = parseForecast(
      {
        ...raw,
        hourly: { ...raw.hourly, precipitation_probability: rain, apparent_temperature: feels },
      },
      { days: 1 },
    )
    const at = (hour: number) => r.days[0]!.hourly.find(h => h.hour === hour)!
    expect(at(9)).toMatchObject({ rainChance: 40, feelsC: 30 })
    expect(at(10)).not.toHaveProperty('rainChance')
    expect(at(10)).not.toHaveProperty('feelsC')
    expect(at(11).rainChance).toBe(100)
    // Without the series (an older proxy copy) neither is set.
    expect(parseForecast(raw, { days: 1 }).days[0]!.hourly[0]).not.toHaveProperty('rainChance')
  })
})

describe('forecastView', () => {
  const data = parseForecast(rawPayload(10), { fetchedAt: NOW_MS })

  it('picks today and tomorrow by the location date and labels days from it', () => {
    const view = forecastView(data, zonedNow(TZ, NOW_MS))
    expect(view.now).toMatchObject({ date: FIRST_DAY, hour: 10, minute: 30 })
    expect(view.forecast.map(d => d.label).slice(0, 3)).toEqual([
      'Today',
      'Tomorrow',
      'Wed, Jun 17',
    ])
    expect(view.today).toBe(view.forecast[0]!.hourly)
    expect(view.tomorrow).toBe(view.forecast[1]!.hourly)
    expect(view.forecast[0]!.daylight).toBeNull()
  })

  it("gives each day its daylight at the forecast's place", () => {
    const view = forecastView(data, zonedNow(TZ, NOW_MS), { lat: 34.05, lon: -118.24 })
    // Los Angeles in mid-June: sunrise 5:41am and sunset 8:06pm, on 5-minute steps.
    expect(view.forecast[0]!.daylight).toEqual({ from: 5.75, to: 20 + 5 / 60 })
    expect(view.forecast.every(d => d.daylight && d.daylight.to > d.daylight.from)).toBe(true)
  })

  it('rolls over at the location midnight: yesterday drops out', () => {
    const afterMidnight = Date.parse('2026-06-16T00:01:00-07:00')
    const view = forecastView(data, zonedNow(TZ, afterMidnight))
    expect(view.forecast[0]).toMatchObject({ dateStr: '2026-06-16', label: 'Today' })
    expect(view.forecast[1]).toMatchObject({ dateStr: '2026-06-17', label: 'Tomorrow' })
    expect(view.forecast).toHaveLength(9)
  })

  it('stops presenting an old reading as current', () => {
    const fresh = forecastView(data, zonedNow(TZ, NOW_MS + CURRENT_READING_MAX_AGE_MS))
    expect(fresh.current).toEqual(data.current)
    // Two hours later the 12:00 forecast hour stands in for "now".
    const later = forecastView(data, zonedNow(TZ, NOW_MS + 2 * 3_600_000))
    expect(later.current).toEqual({ uv: 12, tempC: 20, condition: 'Clear', forecast: true })
  })

  it('reads "now" at night from the forecast, or as unknown, never from the old reading', () => {
    const at = (hours: number, from = data) =>
      forecastView(from, zonedNow(TZ, NOW_MS + hours * 3_600_000)).current
    // 10:30pm and, past midnight, 12:30am: the fixture's UV is its hour.
    expect(at(12)).toEqual({ uv: 22, tempC: 20, condition: 'Clear', forecast: true })
    expect(at(14)).toMatchObject({ uv: 0, forecast: true })
    const raw = rawPayload(1)
    const blank = { ...raw.hourly, uv_index: raw.hourly.uv_index.map(() => null) }
    const unknown = parseForecast({ ...raw, hourly: blank }, { fetchedAt: NOW_MS })
    expect(at(1, unknown)).toEqual(data.current)
    expect(at(2, unknown)).toBeNull()
  })

  it('keeps the night hours out of the days the screens plan in', () => {
    const view = forecastView(data, zonedNow(TZ, NOW_MS))
    expect(data.days[0]!.night!.map(h => h.hour)).toEqual([0, 1, 2, 3, 4, 5, 21, 22, 23])
    expect(view.forecast[0]).not.toHaveProperty('night')
    expect(view.today.map(h => h.hour)).not.toContain(22)
  })

  it('counts how far ahead a day was forecast from the fetch, not from today', () => {
    const later = forecastView(data, zonedNow(TZ, NOW_MS + 3 * 86_400_000))
    expect(later.forecast.map(d => d.leadDays)).toEqual([3, 4, 5, 6, 7, 8, 9])
  })

  it('has no today when the whole forecast is in the past', () => {
    const view = forecastView(data, zonedNow(TZ, Date.parse('2026-07-01T09:00:00-07:00')))
    expect(view.forecast).toEqual([])
    expect(view.today).toEqual([])
  })

  it('does not depend on the device time zone', () => {
    const results = withDeviceZones(() => {
      const parsed = parseForecast(rawPayload(3, null), {
        timeZone: TZ,
        fetchedAt: NOW_MS,
      })
      const view = forecastView(parsed, zonedNow(parsed.timezone, NOW_MS))
      return {
        now: view.now,
        labels: view.forecast.map(d => `${d.dateStr} ${d.label}`),
        todayHours: view.today.map(h => h.hour),
        current: view.current,
      }
    })
    expect(results.UTC).toEqual(results['America/Los_Angeles'])
    expect(results['Asia/Tokyo']).toEqual(results['America/Los_Angeles'])
    expect(results.UTC!.labels[0]).toBe('2026-06-15 Today')
  })
})

describe('mergeForecast', () => {
  const HOUR = 3_600_000
  const now = zonedNow(TZ, NOW_MS + HOUR)
  const kept = parseForecast(rawPayload(10), { fetchedAt: NOW_MS })
  /** An answer an hour later whose UV series was changed. */
  const answer = (edit: (uv: number[]) => (number | null)[], days = 10) => {
    const raw = rawPayload(days)
    return parseForecast(
      { ...raw, hourly: { ...raw.hourly, uv_index: edit(raw.hourly.uv_index) } },
      { fetchedAt: NOW_MS + HOUR },
    )
  }

  it('takes a complete answer as it is', () => {
    const fresh = answer(uv => uv)
    expect(mergeForecast(fresh, kept, now)).toEqual(fresh)
    expect(mergeForecast(fresh, null, now)).toEqual(fresh)
  })

  it('refuses an answer without hours for the rest of today, with or without another', () => {
    for (const edit of [
      (uv: number[]) => uv.slice(0, 5),
      (uv: number[]) => uv.map(() => null),
      (uv: number[]) => uv.map((value, i) => (i < 24 ? null : value)),
    ]) {
      expect(() => mergeForecast(answer(edit), kept, now)).toThrow('missing hours of today')
      expect(() => mergeForecast(answer(edit), null, now)).toThrow('missing hours of today')
    }
  })

  it('refuses one that knows less of the rest of today, not of the hours gone by', () => {
    const without = (label: number) => answer(uv => uv.map((v, i) => (i === label ? null : v)))
    expect(() => mergeForecast(without(15), kept, now)).toThrow('missing hours of today')
    // Without anything better, a gap is only a gap.
    expect(mergeForecast(without(15), null, now).days).toHaveLength(10)
    // 8:00 is over at 11:30.
    expect(mergeForecast(without(9), kept, now).fetchedAt).toBe(NOW_MS + HOUR)
  })

  it('keeps later days the answer lacks whole, each with its own age', () => {
    // The fifth day stops at noon and the rest are missing.
    const fresh = answer(uv => uv.slice(0, 4 * 24 + 12))
    const merged = mergeForecast(fresh, kept, now)
    expect(merged.days.slice(0, 4)).toEqual(fresh.days.slice(0, 4))
    expect(merged.days.slice(4)).toEqual(
      kept.days.slice(4).map(day => ({ ...day, fetchedAt: NOW_MS })),
    )
    // A second short answer does not make the kept days look newer.
    const again = mergeForecast({ ...fresh, fetchedAt: NOW_MS + 2 * HOUR }, merged, now)
    expect(again.days.slice(4)).toEqual(merged.days.slice(4))
    // Days the answer does not have at all are kept too, in order.
    expect(
      mergeForecast(
        answer(uv => uv, 3),
        kept,
        now,
      ).days.map(d => d.dateStr),
    ).toEqual(kept.days.map(d => d.dateStr))
  })

  it('never mixes in a forecast read in another time zone', () => {
    const fresh = answer(uv => uv, 3)
    expect(mergeForecast(fresh, { ...kept, timezone: 'America/Denver' }, now)).toEqual(fresh)
  })
})

describe('dayLabel', () => {
  it('names today and tomorrow, then short dates, across month ends', () => {
    expect(dayLabel('2026-06-30', '2026-06-30')).toBe('Today')
    expect(dayLabel('2026-07-01', '2026-06-30')).toBe('Tomorrow')
    expect(dayLabel('2026-07-02', '2026-06-30')).toBe('Thu, Jul 2')
  })
})

describe('fetchForecast', () => {
  afterEach(() => vi.restoreAllMocks())

  it('requests cloudcover and the right day count, then parses', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => rawPayload(5) })
    vi.stubGlobal('fetch', fetchMock)
    const r = await fetchForecast(loc, { days: 5 })
    const url = fetchMock.mock.calls[0]![0] as string
    expect(url).toContain('cloudcover')
    expect(url).toContain('uv_index_clear_sky')
    expect(url).toContain('timezone=auto')
    expect(url).toContain('forecast_days=5')
    expect(r.days.length).toBe(5)
  })

  it('throws on a non-ok response', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }))
    await expect(fetchForecast(loc)).rejects.toThrow()
  })

  it('calls Open-Meteo directly, without App Check, until the proxy is switched on', async () => {
    vi.stubEnv('NEXT_PUBLIC_FUNCTIONS_URL', 'https://fn.example.com/project/us-central1')
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => rawPayload(10) })
    vi.stubGlobal('fetch', fetchMock)
    await fetchForecast(loc)
    expect(fetchMock.mock.calls[0]![0]).toMatch(/^https:\/\/api\.open-meteo\.com\//)
    expect(appCheck.token).not.toHaveBeenCalled()
    vi.unstubAllEnvs()
  })

  it('goes through the forecast proxy with an App Check token once switched on', async () => {
    vi.stubEnv('NEXT_PUBLIC_FUNCTIONS_URL', 'https://fn.example.com/project/us-central1/')
    vi.stubEnv('NEXT_PUBLIC_FORECAST_PROXY', '1')
    appCheck.token.mockResolvedValue('app-check-token')
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => rawPayload(10) })
    vi.stubGlobal('fetch', fetchMock)
    const forecast = await fetchForecast({ ...loc, lat: 34.0522, lon: -118.2437 }, { days: 2 })
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('https://fn.example.com/project/us-central1/forecast?lat=34.05&lon=-118.24')
    expect(init.headers).toEqual({ 'X-Firebase-AppCheck': 'app-check-token' })
    // The proxy always serves ten days; the app keeps the days it asked for.
    expect(forecast.days.length).toBe(2)

    appCheck.token.mockResolvedValue(null)
    await expect(fetchForecast(loc)).rejects.toThrow('app verification is not set up')
    vi.unstubAllEnvs()
  })

  it('reads the proxy switch and the Functions URL together', () => {
    expect(forecastProxyBaseUrl({ proxy: '1', functionsUrl: 'https://fn.example.com/' })).toBe(
      'https://fn.example.com',
    )
    expect(forecastProxyBaseUrl({ proxy: '1', functionsUrl: '' })).toBeNull()
    expect(forecastProxyBaseUrl({ proxy: '', functionsUrl: 'https://fn.example.com' })).toBeNull()
  })
})

describe('a forecast across a daylight saving change (REVIEW10 VERIFY10 N1)', () => {
  // Fetched on Thursday 5 March 2026 in New York (EST, -5): Open-Meteo labels every hour
  // with -5, also after the clocks go forward on Sunday 8 March. UV peaks at 17:00 UTC.
  function springForward() {
    const time: string[] = []
    const uv_index: number[] = []
    const temperature_2m: number[] = []
    const weathercode: number[] = []
    for (let i = 0; i < 7 * 24; i++) {
      const instant = Date.parse('2026-03-05T05:00:00Z') + i * 3_600_000
      time.push(new Date(instant - 5 * 3_600_000).toISOString().slice(0, 16))
      // Each label carries the mean of the hour before it.
      const fromNoon = Math.abs(new Date(instant - 3_600_000).getUTCHours() - 17)
      uv_index.push(Math.max(0, 6 - fromNoon))
      temperature_2m.push(10)
      weathercode.push(0)
    }
    return {
      timezone: 'America/New_York',
      utc_offset_seconds: -18_000,
      latitude: 40.71,
      longitude: -74.01,
      current: { time: '2026-03-05T09:00', uv_index: 2, temperature_2m: 5, weathercode: 0 },
      hourly: { time, uv_index, temperature_2m, weathercode },
    }
  }

  it('puts the peak at 1pm on the clock after the change, and the hours that follow on it', () => {
    const data = parseForecast(springForward(), {
      days: 6,
      fetchedAt: Date.parse('2026-03-05T14:00:00Z'),
    })
    const peakOf = (date: string) => {
      const hours = data.days.find(day => day.dateStr === date)!.hourly
      return hours.reduce((best, h) => (h.uv > best.uv ? h : best)).hour
    }
    expect(peakOf('2026-03-06')).toBe(12)
    expect(peakOf('2026-03-09')).toBe(13)
    // The days are whole and ordered, with no hour twice.
    const monday = data.days.find(day => day.dateStr === '2026-03-09')!.hourly.map(h => h.hour)
    expect(monday).toEqual([...Array(15).keys()].map(h => h + 6))
  })
})
