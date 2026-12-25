// Calendar feed forecast: the daytime UV series per day and the ICS events for
// each activity's best window. The calculations come from @solara/core; the forecast
// itself comes from the shared forecast cache (forecast/proxy.ts, feed/functions.ts).

import {
  type Daylight,
  type IcsEvent,
  type PreferredHours,
  type RecommendationHour,
  type WeatherHour,
  bestWindow,
  daylightHours,
  effectiveMaxUV,
  findWindows,
  formatUV,
  forecastDates,
  forecastPlannableHours,
  hourlyRows,
  lowestUVWindow,
  skyHourFields,
  isPlannableHour,
  parseOpenMeteoResponse,
  parsePlanningPreferences,
  planningFor,
  planningHours,
  runsOn,
  validActivityId,
  windowEventSummary,
  windowEventUid,
} from '#core'
import m from '#core/messages/server'
import { timeFit } from '#core/next-slot'
import { tooLongText } from '#core/sunscreen'

export interface SunForecastDay {
  dateStr: string
  /**
   * UV with the forecast clouds, and under a clear sky when the provider gave it, with the
   * hour's chance of rain and feels-like temperature (weather-fit.ts) when known.
   */
  hourly: (RecommendationHour & { clearSkyUV?: number } & Partial<WeatherHour>)[]
  /** The day's hours with the sun up at the place, which bound its windows, as in the app. */
  daylight?: Daylight | null
}

export { bestWindow, effectiveMaxUV, runsOn }

export function safeWindows(
  hourly: RecommendationHour[],
  maxUV: number,
  durationMins?: number,
  activity?: { preferredHours?: PreferredHours | null },
) {
  return findWindows(hourly, maxUV, durationMins, activity?.preferredHours)
}

/**
 * Plannable hours with a known UV (6:00-20:59, widened to every hour the sun is up,
 * forecastPlannableHours), grouped by date. Unknown hours are omitted.
 * With the forecast's `place`, each day also carries its daylight (sunrise to sunset in
 * the forecast's zone), so no window is offered in the dark, as in the app.
 */
export function parseSunForecast(
  raw: unknown,
  days: number,
  place?: { lat: number; lon: number },
): SunForecastDay[] {
  const response = parseOpenMeteoResponse(raw)
  const rows = hourlyRows(response)
  const zone = response.timezone
  // The sun's times at the subscriber's place when known, else at the forecast's cell.
  const position = place ? { ...response, latitude: place.lat, longitude: place.lon } : response
  const sunUp = (dateStr: string) =>
    place && zone ? { daylight: daylightHours(place, dateStr, zone) } : {}
  return forecastDates(rows)
    .slice(0, days)
    .map(dateStr => ({
      dateStr,
      ...sunUp(dateStr),
      hourly: rows
        .filter(
          row =>
            row.date === dateStr && isPlannableHour(row, forecastPlannableHours(position, dateStr)),
        )
        .map(row => ({
          hour: row.hour,
          ...skyHourFields(row),
          ...(row.rainChance !== null && { rainChance: row.rainChance }),
          ...(row.feelsC !== null && { feelsC: row.feelsC }),
        })),
    }))
}

/** "6:00", "7:10": a fractional local hour in the description's 24-hour clock. */
function clock(hours: number): string {
  const minutes = Math.round(hours * 60)
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`
}

/**
 * Build ICS events for each activity's best window on each eligible day. The account's
 * activities are read as the app reads them (packages/core/src/planning.ts): invalid
 * ones are skipped and bad fields fall back to the app's defaults. An event whose activity
 * is too long for the skin type at its time says so first, as in the app. The words are in
 * the active language: the feed builds them in the account's (inAccountLanguage).
 */
export function buildSunEvents(user: unknown, forecast: SunForecastDay[]): IcsEvent[] {
  const prefs = parsePlanningPreferences(user)
  const { skinType } = planningFor(prefs)
  const activities = prefs.activities.filter(act => validActivityId(act.id))
  const events: IcsEvent[] = []
  for (const day of forecast) {
    for (const act of activities) {
      if (!runsOn(act, day.dateStr)) continue
      // Each hour is judged as in the app: clouds counted once, then shade and surface,
      // and the hours with likely rain or too much heat for the activity skipped.
      const hourly = planningHours(day.hourly, act)
      const windows = findWindows(
        hourly,
        effectiveMaxUV(act),
        act.durationMins ?? 30,
        act.preferredHours,
        day.daylight,
      )
      const win = lowestUVWindow(windows)
      if (!win) continue
      const durH = (act.durationMins ?? 30) / 60
      const start = win.from
      const end = Math.min(win.from + durH, win.to)
      const basis = { hours: hourly, skinType, busy: [] }
      const at = { from: start, to: end }
      const tooLong = tooLongText(timeFit(act, basis, at, windows), at, clock)
      events.push({
        uid: windowEventUid(day.dateStr, act.id, start),
        summary: windowEventSummary(act),
        description: [
          ...(tooLong ? [tooLong] : []),
          m.feedDescription(clock(win.from), clock(win.to), formatUV(win.avgUV), !!act.sunscreen),
        ].join('\n'),
        dateStr: day.dateStr,
        start,
        end,
      })
    }
  }
  return events
}
