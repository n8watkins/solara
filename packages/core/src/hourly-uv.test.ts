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

/** That day as Open-Meteo answers it: each label carries the mean of the hour before. */
function response() {
  const time = Array.from({ length: 24 }, (_, hour) => label(hour))
  const uv = time.map((_, hour) => {
    let sum = 0
    for (let i = 0; i < 60; i++) sum += trueUV(hour - 1 + (i + 0.5) / 60)
    return sum / 60
  })
  return { hourly: { time, uv_index: uv, uv_index_clear_sky: uv } }
}

const hours = parseHourlyRows(response())
  .filter(row => row.uv !== null && row.hour >= 6 && row.hour <= 20)
  .map(row => ({ hour: row.hour, tempC: 25, condition: 'Clear', ...skyHourFields(row) }))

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
