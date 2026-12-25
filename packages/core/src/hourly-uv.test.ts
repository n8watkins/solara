import { describe, expect, it } from 'vitest'
import { coversRestOfToday, hourlyValues, parseHourlyRows, skyHourFields } from './forecast'
import { eventUV } from './events'
import { planActivityDay } from './next-slot'
import { protectionWindow } from './protection'

// Open-Meteo's hourly UV is the mean of the hour BEFORE its label. Read as the hour after
// it, a rising morning looked about an hour safer than it was: fair skin was offered a 90
// minute ride as "fits" while the sun gave it 1.5 times a burn.

const DATE = '2026-03-20'
const label = (hour: number) => `${DATE}T${String(hour).padStart(2, '0')}:00`

/** A tropical day's true UV at a fractional local hour: sunrise 7:00, 12.5 at 13:00. */
const trueUV = (hour: number) =>
  hour <= 7 || hour >= 19 ? 0 : 12.5 * Math.sin((Math.PI * (hour - 7)) / 12) ** 2.42

/** The day's true mean UV over the hour from `from`. */
function meanUV(from: number): number {
  let sum = 0
  for (let i = 0; i < 60; i++) sum += trueUV(from + (i + 0.5) / 60)
  return sum / 60
}

/**
 * That day as Open-Meteo answers it `offset` hours from UTC: each label carries the mean of
 * the whole UTC hour before it, looked up with the offset cut to whole hours.
 */
function response(offset = 0) {
  const time = Array.from({ length: 24 }, (_, hour) => label(hour))
  const uv = time.map((_, hour) => meanUV(hour - Math.trunc(offset) + offset - 1))
  return {
    utc_offset_seconds: offset * 3600,
    hourly: { time, uv_index: uv, uv_index_clear_sky: uv },
  }
}

/** The day's hours as the planners get them. */
const planned = (raw: unknown) =>
  parseHourlyRows(raw)
    .filter(row => row.uv !== null && row.hour >= 6 && row.hour <= 20)
    .map(row => ({ hour: row.hour, tempC: 25, condition: 'Clear', ...skyHourFields(row) }))

const hours = planned(response())

const peakIn = (from: number, to: number) => {
  let peak = 0
  for (let t = from; t <= to; t += 1 / 60) peak = Math.max(peak, trueUV(t))
  return peak
}

describe('hourlyValues', () => {
  it('puts each value on the hour it covers, and leaves the last hour unknown', () => {
    const uvOf = hourlyValues({ time: [label(9), label(10), label(11)], uv_index: [1, 3, 5] })
    expect(uvOf(0)).toMatchObject({ uv: 3, clearSkyUV: null })
    expect(uvOf(1).uv).toBe(5)
    expect(uvOf(2)).toEqual({
      uv: null,
      clearSkyUV: null,
      highUV: null,
      clearSkyHighUV: null,
      rainChance: null,
      weatherCode: null,
    })
  })

  it('puts the chance of rain on the hour it covers, as a whole percent', () => {
    const at = hourlyValues({
      time: [9, 10, 11, 12].map(label),
      precipitation_probability: [70, 10.4, null, 104],
    })
    // The 70% labelled 9:00 is for 8:00 to 9:00.
    expect([0, 1, 2, 3].map(i => at(i).rainChance)).toEqual([10, null, 100, null])
  })

  it('reads a weather code as the rain of the hour before its label, or the sky at it', () => {
    // Clear at 9, rain from 9 to 10, cloudy at 11, thunder from 11 to 12.
    const at = hourlyValues({ time: [9, 10, 11, 12].map(label), weathercode: [0, 61, 3, 95] })
    // The 10:00 hour starts after that rain and the sky at 10:00 is not given: the next.
    expect([0, 1, 2, 3].map(i => at(i).weatherCode)).toEqual([61, 3, 95, null])
    const sky = hourlyValues({ time: [9, 10, 11].map(label), weathercode: [0, 3, null] })
    expect([0, 1, 2].map(i => sky(i).weatherCode)).toEqual([0, 3, null])
  })

  it('leaves the temperatures and cloud cover, which are instant, on their own label', () => {
    const [nine] = parseHourlyRows({
      hourly: {
        time: [label(9), label(10)],
        temperature_2m: [10, 20],
        apparent_temperature: [11, 21],
        cloudcover: [30, 60],
        precipitation_probability: [0, 80],
      },
    })
    expect(nine).toMatchObject({ hour: 9, tempF: 50, feelsC: 11, cloudCover: 30, rainChance: 80 })
  })

  it('gives the UV at the higher edge of the hour, rising or falling', () => {
    const uvOf = hourlyValues({
      time: [8, 9, 10, 11, 12].map(label),
      uv_index: [0, 1, 3, 2, 1],
      uv_index_clear_sky: [0, 2, 6, 4, 2],
    })
    expect(uvOf(0)).toMatchObject({ uv: 1, highUV: 2, clearSkyHighUV: 4 })
    // The top of the day is never lowered toward its neighbours.
    expect(uvOf(1)).toMatchObject({ uv: 3, highUV: 3 })
    expect(uvOf(2)).toMatchObject({ uv: 2, highUV: 2.5 })
  })

  it('finds the next hour by its label, never by position', () => {
    const uvOf = hourlyValues({ time: [label(9), 'garbage', label(11)], uv_index: [1, 2, 5] })
    expect(uvOf(0).uv).toBeNull()
    expect(uvOf(1).uv).toBeNull()
    const shuffled = hourlyValues({ time: [label(10), label(9)], uv_index: [3, 1] })
    expect(shuffled(1).uv).toBe(3)
  })

  it('crosses midnight', () => {
    const uvOf = hourlyValues({
      time: ['2026-06-20T23:00', '2026-06-21T00:00'],
      uv_index: [1, 0.4],
    })
    expect(uvOf(0).uv).toBe(0.4)
  })
})

describe('coversRestOfToday', () => {
  const time = Array.from({ length: 24 }, (_, hour) => label(hour))
  const at = Date.parse(`${DATE}T17:30:00Z`) // 11:30 in Mexico City
  const covers = (uv_index: (number | null)[], now = at) =>
    coversRestOfToday({ timezone: 'America/Mexico_City', hourly: { time, uv_index } }, now)

  it('needs a known UV from the hour it is at the place on', () => {
    expect(covers(time.map(() => 1))).toBe(true)
    expect(covers(time.map(() => null))).toBe(false)
    expect(covers([1, 1, 1, 1, 1])).toBe(false)
    // The noon label is the 11:00 hour's: enough at 11:30, not an hour later.
    const untilNoon = time.map((_, hour) => (hour <= 12 ? 1 : null))
    expect(covers(untilNoon)).toBe(true)
    expect(covers(untilNoon, at + 3_600_000)).toBe(false)
    // Another day's hours say nothing about today.
    expect(
      covers(
        time.map(() => 1),
        at + 86_400_000,
      ),
    ).toBe(false)
    expect(coversRestOfToday({ hourly: { time: [], uv_index: [] } }, at)).toBe(false)
  })
})

describe('a rising morning is judged by the UV it reaches', () => {
  const ride = {
    id: 'mtb',
    name: 'Ride',
    icon: '🚵',
    durationMins: 90,
    maxUV: 3,
    sunscreen: false,
    preferredHours: { from: 7, to: 12 },
  }
  const daylight = { from: 7, to: 19 }

  it('keeps the latest morning slot under the limit, and its peak and burn fit honest', () => {
    for (const timePreference of ['earliest', 'latest'] as const) {
      const plan = planActivityDay(hours, { ...ride, timePreference }, 'fair', { daylight })
      const slot = plan.slot!
      const peak = peakIn(slot.start, slot.end)
      expect(peak).toBeLessThanOrEqual(ride.maxUV + 0.1)
      expect(plan.fit!.uv).toBeGreaterThanOrEqual(Math.round(peak * 10) / 10 - 0.1)
      expect(slot.peakUV).toBe(plan.fit!.uv)
      const window = plan.windows[0]!
      expect(window.peakUV).toBeGreaterThanOrEqual(
        Math.round(peakIn(window.from, window.to) * 10) / 10 - 0.1,
      )
    }
  })

  it('starts protection no later than the UV really reaches 2.5', () => {
    let crossing = 7
    while (trueUV(crossing) < 2.5) crossing += 1 / 60
    const window = protectionWindow(hours, daylight)!
    expect(window.from).toBeLessThanOrEqual(crossing + 1 / 60)
    expect(window.from).toBeGreaterThan(crossing - 0.5)
  })

  it("gives an event its hour's high as the peak and the hours' means as the average", () => {
    const at = Date.parse(`${DATE}T09:00:00Z`)
    const uv = eventUV({
      start: at,
      end: at + 3_600_000,
      timeZone: 'UTC',
      hoursOn: () => hours,
      planDays: 1,
      today: DATE,
    })
    const nine = hours.find(h => h.hour === 9)!
    expect(uv).toMatchObject({ kind: 'forecast', peakUV: nine.highUV, avgUV: nine.uv })
    expect(nine.highUV).toBeGreaterThanOrEqual(Math.round(peakIn(9, 10) * 10) / 10 - 0.1)
  })
})

// Open-Meteo looks its hourly values up with the zone's offset cut to whole hours, but writes
// the labels with the true one (https://github.com/open-meteo/open-meteo/issues/2163). In
// India the value labelled 10:00 is the mean from 9:30 to 10:30, so read as the hour before
// its label it ended protection half an hour too soon.
describe('a zone that is not a whole number of hours from UTC', () => {
  /** When the day's true UV reaches 2.5, and when it falls below it. */
  let up = 7
  while (trueUV(up) < 2.5) up += 1 / 60
  let down = 19
  while (trueUV(down) < 2.5) down -= 1 / 60

  it.each([
    ['India', 5.5],
    ['Nepal', 5.75],
    ['Adelaide in summer', 10.5],
    ['Eucla', 8.75],
    ['Newfoundland in summer', -2.5],
    ['the Marquesas', -9.5],
    ['Pakistan, a whole-hour zone', 5],
    ['Los Angeles, a whole-hour zone', -7],
  ])('gives each hour its own UV, and protection its own times: %s', (_, offset) => {
    const day = planned(response(offset))
    expect(day.map(h => h.hour)).toEqual([...Array(15).keys()].map(h => h + 6))
    for (const { hour, uv, highUV } of day) {
      expect(Math.abs(uv - meanUV(hour))).toBeLessThan(0.15)
      expect(highUV).toBeGreaterThan(peakIn(hour, hour + 1) - 0.4)
    }
    const window = protectionWindow(day, { from: 7, to: 19 })!
    expect(window.from).toBeLessThanOrEqual(up + 1 / 60)
    expect(window.from).toBeGreaterThan(up - 0.25)
    expect(window.to).toBeGreaterThanOrEqual(down - 1 / 60)
    expect(window.to).toBeLessThan(down + 0.25)
  })

  const zone = (offset: number, hourly: Parameters<typeof hourlyValues>[0]) => {
    const at = hourlyValues(hourly, offset * 3600)
    return hourly.time.map((_, index) => at(index))
  }

  it('takes from each value the part of the hour it covers', () => {
    const time = [8, 9, 10, 11, 12, 13].map(label)
    const tenAt = (offset: number) => zone(offset, { time, uv_index: [0, 1, 2, 3, 4, 5] })[2]
    // The hour from 10:00 is half in 9:30-10:30 (labelled 10:00), half in 10:30-11:30, whose
    // mean is the UV at 11:00.
    expect(tenAt(5.5)).toMatchObject({ uv: 2.5, highUV: 3 })
    // 45 minutes of it are in 9:45-10:45 (labelled 10:00), 15 in 10:45-11:45.
    expect(tenAt(5.75)).toMatchObject({ uv: 2.3, highUV: 2.8 })
    // West of Greenwich 9:30-10:30 is labelled 11:00, and 10:30-11:30 is labelled 12:00.
    expect(tenAt(-3.5)).toMatchObject({ uv: 3.5, highUV: 4 })
  })

  it('follows the curve at the top of the day and never goes below 0 at dawn', () => {
    const day = { time: [5, 6, 7, 8, 9, 10].map(label), uv_index: [0, 0, 4, 6, 6, 4] }
    // A straight mix would say 6 for 8:00 to 9:00, the top of the day.
    expect(zone(5.5, day).map(h => h.uv)).toEqual([0, 1.9, 5.3, 6.3, 5, null])
  })

  it('keeps broken clouds between the values around them and the clear-sky UV', () => {
    const time = [8, 9, 10, 11].map(label)
    const hole = zone(5.5, { time, uv_index: [8, 0.5, 0.5, 8] })[1]
    expect(hole).toMatchObject({ uv: 0.5, highUV: 0.5 })
    // Yangon, 9 June 2026: the curve alone would say 8.5.
    const burst = { time, uv_index: [0.7, 7.2, 8.1, 1.1], uv_index_clear_sky: [5.5, 7.3, 8.5, 9] }
    expect(zone(6.5, burst)[1]).toMatchObject({ uv: 8, clearSkyUV: 8 })
  })

  it('leaves an hour unknown when half of it is', () => {
    const time = [8, 9, 10, 11, 12].map(label)
    // No value, or one that cannot be a UV.
    for (const unknown of [null, -1]) {
      const known = (offset: number) =>
        zone(offset, { time, uv_index: [1, 2, unknown, 4, 5] }).map(h => h.uv !== null)
      expect(known(5.5)).toEqual([true, false, false, true, false])
      expect(known(-3.5)).toEqual([false, false, true, false, false])
    }
    // The last known hour still has a high, from the edge that is known.
    expect(zone(5.5, { time, uv_index: [6, 5, 4, 3, 2] })[3]).toMatchObject({ uv: 2.5, highUV: 3 })
  })

  it('names the weather of the same hours east and west of Greenwich', () => {
    // Read at half past each hour from 8:30: rain until 10:30, fog until noon, then clear.
    const weathercode = [61, 61, 61, 45, 0, 0]
    const from9 = (offset: number, first: number) => {
      const time = weathercode.map((_, i) => label(first + i))
      return zone(offset, { time, weathercode })
        .slice(9 - first, 13 - first)
        .map(h => h.weatherCode)
    }
    // India labels 8:30 as 8:00, Newfoundland as 9:00.
    expect(from9(5.5, 8)).toEqual([61, 45, 45, 0])
    expect(from9(-2.5, 9)).toEqual([61, 45, 45, 0])
  })

  it('moves the chance of rain the same way, and the rain to the hour it covers most of', () => {
    const hourly = {
      time: [8, 9, 10, 11, 12].map(label),
      precipitation_probability: [0, 0, 80, 40, 0],
      weathercode: [0, 0, 61, 3, 3],
    }
    // India: 80% from 9:30 to 10:30, 40% from 10:30 to 11:30.
    expect(zone(5.5, hourly).map(h => h.rainChance)).toEqual([0, 40, 60, 20, null])
    // Nepal: the rain is from 9:45 to 10:45, three quarters of it in the 10:00 hour.
    expect(zone(5.75, hourly).map(h => h.rainChance)).toEqual([0, 20, 70, 30, null])
    expect(zone(5.75, hourly).map(h => h.weatherCode)).toEqual([0, 0, 61, 3, 3])
  })

  it('stays right if Open-Meteo writes the true time of its values instead', () => {
    const raw = {
      timezone: 'Asia/Kolkata',
      utc_offset_seconds: 19_800,
      hourly: {
        time: Array.from({ length: 24 }, (_, hour) => label(hour).replace(':00', ':30')),
        uv_index: Array.from({ length: 24 }, (_, hour) => meanUV(hour - 0.5)),
      },
    }
    expect(planned(raw)).toEqual(
      planned({
        ...raw,
        hourly: { time: response().hourly.time, uv_index: response(5.5).hourly.uv_index },
      }),
    )
  })
})
