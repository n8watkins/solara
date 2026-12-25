// Open-Meteo parsing shared by the web app, the calendar feed and the
// notification worker. Keep it free of Firebase, browser and Node-only APIs so
// every surface reads the provider the same way.
//
// The response is validated at this boundary by readOpenMeteoResponse, by hand so that
// Valibot stays out of a guest's first load. Missing values are never
// coerced: a UV or temperature that is not a finite number is `null`, and an hour
// without a known UV is dropped from the daytime series. The recommendation
// engine never bridges a dropped hour, so an unknown hour can never become part
// of a recommended window.

import { isPlainRecord } from './plain-record'
import m from './messages/core'
import { daylightHours, type Daylight } from './sun-times'
import { isIanaTimeZone, isoDateOf, wallClockAt } from './zoned-time'

export const OPEN_METEO_FORECAST_URL = 'https://api.open-meteo.com/v1/forecast'
/** Open-Meteo's commercial endpoint: the same API on its own host, with an API key. */
export const OPEN_METEO_CUSTOMER_FORECAST_URL = 'https://customer-api.open-meteo.com/v1/forecast'
/**
 * The hours a day is planned in when the sun's times are unknown, and the least a day
 * is planned in otherwise (plannableHours widens them to every hour the sun is up).
 */
export const DAY_START_HOUR = 6
export const DAY_END_HOUR = 20
export const FETCH_TIMEOUT_MS = 5000

/**
 * WMO weather interpretation codes (Open-Meteo `weathercode`) to short labels.
 * Each row covers codes up to and including `max`.
 */
export const WEATHER_LABELS: readonly { max: number; label: string }[] = Object.freeze([
  { max: 0, label: 'Clear' },
  { max: 3, label: 'Partly cloudy' },
  { max: 49, label: 'Foggy' },
  { max: 67, label: 'Rainy' },
  { max: 77, label: 'Snowy' },
  { max: 82, label: 'Showers' },
  { max: 86, label: 'Snowy' },
  { max: 99, label: 'Stormy' },
])

/** Each stored label's words in the page's language (weatherConditionText). */
const CONDITION_TEXT: Readonly<Record<string, () => string>> = Object.freeze({
  Clear: () => m.conditionClear,
  'Partly cloudy': () => m.conditionPartlyCloudy,
  Foggy: () => m.conditionFoggy,
  Rainy: () => m.conditionRainy,
  Snowy: () => m.conditionSnowy,
  Showers: () => m.conditionShowers,
  Stormy: () => m.conditionStormy,
  Unknown: () => m.conditionUnknown,
})

/**
 * A stored condition label (weatherLabel, kept in English in forecasts and caches so
 * they never depend on the language) in the page's language; an unknown one as is.
 */
export function weatherConditionText(label: string): string {
  return CONDITION_TEXT[label]?.() ?? label
}

/** A WMO weather code as a short label ("Unknown" when missing or out of range). */
export function weatherLabel(code: number | null | undefined): string {
  if (typeof code !== 'number' || !Number.isInteger(code) || code < 0) return 'Unknown'
  return WEATHER_LABELS.find(row => code <= row.max)?.label ?? 'Unknown'
}

/** The provider's raw forecast as requested. Values may be `null` where it has no data. */
export interface OpenMeteoPayload {
  /** IANA zone of the forecast location (Open-Meteo `timezone=auto`). */
  timezone?: string
  /**
   * The one UTC offset (seconds) Open-Meteo wrote every hourly label in: the zone's
   * offset when the forecast was fetched, even for days after a daylight saving change
   * (forecastClock reads the labels with it).
   */
  utc_offset_seconds?: number
  /** The forecast grid cell's position, for the day's sun times (plannableHours). */
  latitude?: number
  longitude?: number
  current?: {
    time?: string
    uv_index?: number | null
    temperature_2m?: number | null
    weathercode?: number | null
  }
  hourly: {
    time: string[]
    uv_index?: (number | null)[]
    /**
     * UV under a cloudless sky; `uv_index` already includes the forecast clouds. Both are
     * the mean of the hour BEFORE their label (hourlyValues moves them to the hour they
     * cover).
     */
    uv_index_clear_sky?: (number | null)[]
    temperature_2m?: (number | null)[]
    /** Clouds and fog at the label; rain and snow of the hour BEFORE it (hourlyValues). */
    weathercode?: (number | null)[]
    cloudcover?: (number | null)[]
    /** Chance of rain (or snow) in the hour BEFORE the label, percent (hourlyValues). */
    precipitation_probability?: (number | null)[]
    /** "Feels like" temperature (humidity and wind counted), Celsius. */
    apparent_temperature?: (number | null)[]
  }
}

/** What Solara reads of an Open-Meteo response (readOpenMeteoResponse). */
export interface OpenMeteoResponse {
  timezone?: string
  utc_offset_seconds?: number
  latitude?: number
  longitude?: number
  current?: {
    time?: string
    uv_index: number | null
    temperature_2m: number | null
    weathercode: number | null
  }
  hourly: {
    /** Unreadable timestamps are skipped row by row (see splitTime). */
    time: unknown[]
    uv_index?: (number | null)[]
    uv_index_clear_sky?: (number | null)[]
    temperature_2m?: (number | null)[]
    weathercode?: (number | null)[]
    cloudcover?: (number | null)[]
    precipitation_probability?: (number | null)[]
    apparent_temperature?: (number | null)[]
  }
}

/** The hourly series Solara asks for (appForecastRequest) and reads. */
const SERIES = [
  'uv_index',
  'uv_index_clear_sky',
  'temperature_2m',
  'weathercode',
  'cloudcover',
  'precipitation_probability',
  'apparent_temperature',
] as const

/** A finite number, or undefined for anything else. */
function finiteOrUndefined(input: unknown): number | undefined {
  return typeof input === 'number' && Number.isFinite(input) ? input : undefined
}

/**
 * The parts of an Open-Meteo response Solara reads, or null when it has no hourly time
 * axis (an object `hourly` with an array `time`). Every value is lenient, so a gap stays a
 * gap instead of failing the whole forecast: a value that is not a finite number is null,
 * a series that is not an array, or a timezone that is not a string, is undefined.
 * Other fields are dropped.
 *
 * Written by hand rather than with a Valibot schema, because it runs on a guest's first
 * screen and Valibot stays out of that download (ROADMAP item 52); every rule is
 * covered by core.test.ts.
 */
export function readOpenMeteoResponse(raw: unknown): OpenMeteoResponse | null {
  const source = isPlainRecord(raw) ? raw.hourly : undefined
  if (!isPlainRecord(raw) || !isPlainRecord(source) || !Array.isArray(source.time)) return null
  const hourly: OpenMeteoResponse['hourly'] = { time: Array.from(source.time as unknown[]) }
  for (const key of SERIES) {
    if (!(key in source)) continue
    const series = source[key]
    hourly[key] = Array.isArray(series) ? Array.from(series, finiteOrNull) : undefined
  }
  const response: OpenMeteoResponse = { hourly }
  if ('timezone' in raw) {
    response.timezone = typeof raw.timezone === 'string' ? raw.timezone : undefined
  }
  for (const key of ['utc_offset_seconds', 'latitude', 'longitude'] as const) {
    if (key in raw) response[key] = finiteOrUndefined(raw[key])
  }
  if ('current' in raw) {
    const current = raw.current
    response.current = isPlainRecord(current)
      ? {
          ...('time' in current && {
            time: typeof current.time === 'string' ? current.time : undefined,
          }),
          uv_index: finiteOrNull(current.uv_index),
          temperature_2m: finiteOrNull(current.temperature_2m),
          weathercode: finiteOrNull(current.weathercode),
        }
      : undefined
  }
  return response
}

/** Validate an Open-Meteo response. Throws when it has no hourly time series. */
export function parseOpenMeteoResponse(raw: unknown): OpenMeteoResponse {
  const response = readOpenMeteoResponse(raw)
  if (!response) throw new Error('Forecast response was incomplete')
  return response
}

/** A UTC timestamp as `toISOString` writes one; Date.parse checks its numbers. */
const ISO_TIMESTAMP = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/

/**
 * A forecast as a provider served it: Open-Meteo's shape, plus what Solara's forecast
 * proxy adds when it answers with its last good copy from an earlier hour because the
 * upstream budget or the caller's share is spent (functions/src/forecast/endpoints.ts):
 * `stale: true` and `fetchedAt`, when that copy was fetched upstream (an ISO timestamp).
 * Other providers never send either. The pair is kept only together and well formed,
 * so a fresh answer, or a malformed marker, reads exactly like before.
 */
export type ServedForecast = OpenMeteoResponse & { stale?: true; fetchedAt?: string }

/** Validate a provider's answer (see ServedForecast). Throws like parseOpenMeteoResponse. */
export function parseServedForecast(raw: unknown): ServedForecast {
  const forecast = parseOpenMeteoResponse(raw)
  const { stale, fetchedAt } = raw as { stale?: unknown; fetchedAt?: unknown }
  return stale === true &&
    typeof fetchedAt === 'string' &&
    ISO_TIMESTAMP.test(fetchedAt) &&
    Number.isFinite(Date.parse(fetchedAt))
    ? { ...forecast, stale, fetchedAt }
    : forecast
}

function finiteOrNull(input: unknown): number | null {
  return typeof input === 'number' && Number.isFinite(input) ? input : null
}

/** Forecast UV rounded to one decimal, or null when the provider has no value. */
export function roundUV(input: unknown): number | null {
  const uv = finiteOrNull(input)
  return uv === null || uv < 0 ? null : Math.round(uv * 10) / 10
}

/** Celsius to whole Fahrenheit, or null when the provider has no value. */
export function toFahrenheit(celsius: unknown): number | null {
  const c = finiteOrNull(celsius)
  return c === null ? null : Math.round((c * 9) / 5 + 32)
}

/** A Celsius value rounded to 0.1, or null when the provider has no finite value. */
export function roundCelsius(input: unknown): number | null {
  const c = finiteOrNull(input)
  return c === null ? null : Math.round(c * 10) / 10
}

function roundPercent(input: number | null | undefined): number | null {
  return input == null ? null : Math.round(input)
}

const TIME_PATTERN = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/

/** Where a time label falls on the clock: `minute` is 0 unless it is past the whole hour. */
export interface ClockHour {
  date: string
  hour: number
  minute: number
}

/** Split an Open-Meteo local time ("2026-06-15T10:00") into date, hour and minute, as written. */
export function splitTime(time: unknown): ClockHour | null {
  const match = typeof time === 'string' ? TIME_PATTERN.exec(time) : null
  if (!match?.[1]) return null
  const hour = Number(match[2])
  return hour <= 23 ? { date: match[1], hour, minute: Number(match[3]) } : null
}

/** The place's wall-clock date, hour and minute of an Open-Meteo time label, or null. */
export type ForecastClock = (time: unknown) => ClockHour | null

/**
 * How to read a response's time labels as the place's wall clock.
 *
 * With `timezone=auto`, Open-Meteo writes every label with the one UTC offset in force
 * when the forecast is fetched (`utc_offset_seconds`), so after a daylight saving change
 * inside the forecast every label is an hour off: in spring "12:00" is 1pm on the clock,
 * in autumn 11am (REVIEW10 VERIFY10 N1). Each label is turned back into its instant with
 * that offset, then into the wall clock of the place's IANA zone, so every hour, window,
 * peak, alert and calendar time after the change is right in both hemispheres.
 * On a change day the clock's skipped hour has no row and its repeated hour keeps the
 * first (hourlyRows). A response without the offset or zone (an older cached copy, a
 * test fixture) is read as written.
 */
export function forecastClock(
  response: Pick<OpenMeteoPayload, 'timezone' | 'utc_offset_seconds'>,
): ForecastClock {
  const { timezone, utc_offset_seconds: offset } = response
  if (typeof offset !== 'number' || !Number.isFinite(offset) || !isIanaTimeZone(timezone)) {
    return splitTime
  }
  return time => {
    const labelAsUtc = labelMs(time)
    if (labelAsUtc === null) return null
    const local = wallClockAt(labelAsUtc - offset * 1000, timezone)
    // A zone whose change is not a whole hour (Lord Howe Island's 30 minutes) puts the
    // labels on the half hour; each counts for the hour it falls in.
    return { date: isoDateOf(local), hour: local.hour, minute: local.minute }
  }
}

/** One hour's UV: its means, and the highest it is expected to reach within the hour. */
export interface HourUVValues {
  /** Mean UV over the hour, forecast clouds included. */
  uv: number | null
  /** Mean UV over the hour under a cloudless sky, when requested. */
  clearSkyUV: number | null
  /** The highest UV within the hour, at its higher edge (see hourlyValues). */
  highUV: number | null
  /** The same under a cloudless sky. */
  clearSkyHighUV: number | null
}

/** What the provider says of one hour as a whole, moved to the hour it covers. */
export interface HourValues extends HourUVValues {
  /** Chance of rain in the hour, percent (0-100). */
  rainChance: number | null
  /** The hour's WMO weather code: its rain or snow, else the sky as it starts. */
  weatherCode: number | null
}

/** A time label as if it were UTC (epoch ms), or null when it cannot be read. */
function labelMs(time: unknown): number | null {
  const match = typeof time === 'string' ? TIME_PATTERN.exec(time) : null
  if (!match) return null
  const ms = Date.parse(`${match[1]}T${match[2]}:${match[3]}:00Z`)
  return Number.isFinite(ms) ? ms : null
}

/** The first WMO weather code that means rain or snow (drizzle); lower ones are the sky's. */
const FIRST_PRECIPITATION_CODE = 50

/**
 * The UV, chance of rain and weather of the clock hour each time label falls in, by the
 * label's index and its minutes past that hour (ForecastClock).
 *
 * Open-Meteo's `uv_index`, `uv_index_clear_sky` and `precipitation_probability` cover the
 * hour BEFORE their label ("average of the preceding hour", "probability ... of the
 * preceding hour", https://open-meteo.com/en/docs), so the hour from 9:00 to 10:00 is the
 * value labelled 10:00. Read as the 9:00 hour's, every morning looked about an hour safer
 * than it is, and rain was planned around an hour late. A weather code is both: "instant
 * for clouds and fog, preceding hour for precipitation". Temperatures and cloud cover are
 * instant, so they stay on their own label. Labels are matched by time, not by position,
 * and an hour whose following label is missing (the forecast's last) is unknown, not
 * guessed.
 *
 * Those hours are whole UTC hours. In a zone that is not a whole number of hours from UTC,
 * Open-Meteo looks them up with the offset cut to whole hours but writes the labels with the
 * true one (https://github.com/open-meteo/open-meteo/issues/2163): in India (+5:30) the
 * value labelled 10:00 is the mean from 9:30 to 10:30. There each clock hour takes its share
 * of the two values that cover it; rain or snow goes to the hour it covers most of, and the
 * sky is the first one read inside the hour. If Open-Meteo moves the labels to the values'
 * true times, this stays right; if it moves the values to the labels, `utcOffsetSeconds`
 * has to go.
 *
 * The mean hides how far the UV climbs inside the hour, so each hour also carries its
 * high: the UV at its higher edge, taken as the mean of the hour around that edge, and
 * never below its own mean. Plans and burn times are judged by it (planningUV).
 */
export function hourlyValues(
  hourly: Pick<
    OpenMeteoResponse['hourly'],
    'time' | 'uv_index' | 'uv_index_clear_sky' | 'precipitation_probability' | 'weathercode'
  >,
  utcOffsetSeconds = 0,
): (index: number, minute?: number) => HourValues {
  /** Each label's instant in hours since 1970 UTC, or NaN when it cannot be read. */
  const instants = hourly.time.map(
    time => ((labelMs(time) ?? NaN) / 1000 - utcOffsetSeconds) / 3600,
  )
  /** Each value's index, by the whole UTC hour it ends at. */
  const indexAt = new Map<number, number>()
  instants.forEach((at, index) => {
    const end = utcOffsetSeconds < 0 ? Math.floor(at) : Math.ceil(at)
    if (!indexAt.has(end)) indexAt.set(end, index)
  })
  // An unreadable label is no hour.
  indexAt.delete(NaN)
  type Series = (number | null)[] | undefined
  const valueAt = (series: Series, utcHour: number): number | null =>
    series?.[indexAt.get(utcHour) ?? -1] ?? null
  /**
   * The value over the hour that ends at `end`, or null when part of it is unknown. Where two
   * values cover it, each counts by its share. That alone cuts the top off the day's UV, so
   * with `most` it also follows the curve through the values on either side, but never above
   * `most` or below both of its own values: broken clouds are no curve.
   */
  const during = (series: Series, end: number, most?: number): number | null => {
    const hour = Math.floor(end)
    const share = end - hour
    const first = valueAt(series, hour)
    const second = share === 0 ? first : valueAt(series, hour + 1)
    if (first === null || second === null) return null
    const mix = first * (1 - share) + second * share
    const before = valueAt(series, hour - 1)
    const after = valueAt(series, hour + 2)
    if (most === undefined || share === 0 || before === null || after === null) return mix
    const curve = mix + (share * (1 - share) * (first + second - before - after)) / 4
    return Math.min(most, Math.max(Math.min(first, second), curve))
  }
  const mean = (series: Series, end: number, most: number | null = null): number | null =>
    roundUV(during(series, end, most ?? Infinity))
  const high = (series: Series, end: number, own: number | null): number | null => {
    if (own === null) return null
    const edge = (at: number) => roundUV(during(series, at)) ?? own
    return Math.max(own, edge(end - 0.5), edge(end + 0.5))
  }
  const uv = hourly.uv_index?.map(roundUV)
  const clearSkyUV = hourly.uv_index_clear_sky?.map(roundUV)
  const codes = hourly.weathercode
  return (index, minute = 0) => {
    const end = (instants[index] ?? NaN) + 1 - minute / 60
    const clearSkyMean = mean(clearSkyUV, end)
    const uvMean = mean(uv, end, clearSkyMean)
    const rain = during(hourly.precipitation_probability, end)
    const sky = valueAt(codes, Math.ceil(end) - 1)
    const next = valueAt(codes, Math.round(end))
    const isRain = (code: number | null) => (code ?? 0) >= FIRST_PRECIPITATION_CODE
    return {
      uv: uvMean,
      clearSkyUV: clearSkyMean,
      highUV: high(uv, end, uvMean),
      clearSkyHighUV: high(clearSkyUV, end, clearSkyMean),
      rainChance: rain === null ? null : Math.min(100, Math.max(0, Math.round(rain))),
      // Rain read as the hour starts, or in its middle, counts for the hour before.
      weatherCode: isRain(next) || isRain(sky) ? next : sky,
    }
  }
}

/** The UV fields of a planned hour (SkyHour), as skyHourFields builds them. */
export interface SkyHourFields {
  uv: number
  highUV: number
  clearSkyUV?: number
  clearSkyHighUV?: number
}

/**
 * A row's UV as every planner reads it (the app, the calendar feed and the alerts). The
 * clear-sky values are never below the forecast's, so a provider rounding gap reads as no
 * effect, and are left out when the provider gave none. The row's `uv` must be known.
 */
export function skyHourFields(row: HourUVValues): SkyHourFields {
  const uv = row.uv as number
  const highUV = row.highUV ?? uv
  if (row.clearSkyUV === null) return { uv, highUV }
  return {
    uv,
    highUV,
    clearSkyUV: Math.max(row.clearSkyUV, uv),
    clearSkyHighUV: Math.max(row.clearSkyHighUV ?? row.clearSkyUV, highUV),
  }
}

/** One hourly row of an Open-Meteo response, with unknown values as `null`. */
export interface OpenMeteoHourlyRow extends HourValues {
  date: string
  hour: number
  tempF: number | null
  cloudCover: number | null
  /** Feels-like temperature, Celsius rounded to 0.1. */
  feelsC: number | null
}

/**
 * Every hourly row of an Open-Meteo response, with unknown values as `null`.
 * Rows whose timestamp cannot be read are skipped. Throws when the response has
 * no hourly time series at all.
 */
export function parseHourlyRows(raw: unknown): OpenMeteoHourlyRow[] {
  return hourlyRows(parseOpenMeteoResponse(raw))
}

/**
 * Every hourly row of an already validated response (see parseHourlyRows), in the
 * place's wall clock (forecastClock). An hour the clock repeats on a daylight saving
 * change keeps its first row, so no date has the same hour twice. The UV and rain are
 * those of the hour the row starts (hourlyValues).
 */
export function hourlyRows(response: OpenMeteoResponse): OpenMeteoHourlyRow[] {
  const { hourly } = response
  const clock = forecastClock(response)
  const valuesOf = hourlyValues(hourly, response.utc_offset_seconds)
  const seen = new Set<string>()
  const rows: OpenMeteoHourlyRow[] = []
  hourly.time.forEach((time, index) => {
    const at = clock(time)
    if (!at) return
    const key = `${at.date}T${at.hour}`
    if (seen.has(key)) return
    seen.add(key)
    rows.push({
      date: at.date,
      hour: at.hour,
      ...valuesOf(index, at.minute),
      tempF: toFahrenheit(hourly.temperature_2m?.[index]),
      cloudCover: roundPercent(hourly.cloudcover?.[index]),
      feelsC: roundCelsius(hourly.apparent_temperature?.[index]),
    })
  })
  return rows
}

/**
 * True when a response still says something about today: a known UV for the hour at `now`
 * (epoch ms) or a later one of the same day, on the place's clock. A cut short or empty
 * series does not, however well formed the rest is, and is no answer at all.
 */
export function coversRestOfToday(response: OpenMeteoResponse, now: number): boolean {
  const zone = isIanaTimeZone(response.timezone) ? response.timezone : 'UTC'
  const local = wallClockAt(now, zone)
  const date = isoDateOf(local)
  return hourlyRows(response).some(
    row => row.uv !== null && row.date === date && row.hour >= local.hour,
  )
}

/** The first and last local hour of a day that are planned in (both included). */
export interface PlannableHours {
  first: number
  last: number
}

/** DAY_START_HOUR to DAY_END_HOUR: the hours planned in when the sun's times are unknown. */
export const DEFAULT_PLANNABLE_HOURS: PlannableHours = Object.freeze({
  first: DAY_START_HOUR,
  last: DAY_END_HOUR,
})

/**
 * The hours of a day worth planning in: 6:00 to 20:59, widened to every hour in which
 * the sun is up, so a polar day (the midnight sun) or a place far west in its zone (a
 * 10pm sunset in Kashgar on Beijing time in June) keeps its evening hours instead of being cut
 * at 21:00 (REVIEW10 VERIFY10 N7). Hours outside it are never planned in.
 */
export function plannableHours(daylight: Daylight | null): PlannableHours {
  if (!daylight || daylight.to <= daylight.from) return DEFAULT_PLANNABLE_HOURS
  return {
    first: Math.min(DAY_START_HOUR, Math.floor(daylight.from)),
    last: Math.max(DAY_END_HOUR, Math.ceil(daylight.to) - 1),
  }
}

/**
 * The plannable hours of `date` in a forecast, from the sun's times at the forecast's
 * own position and zone (DEFAULT_PLANNABLE_HOURS when the response names neither).
 */
export function forecastPlannableHours(
  response: Pick<OpenMeteoPayload, 'latitude' | 'longitude' | 'timezone'>,
  date: string,
): PlannableHours {
  const { latitude: lat, longitude: lon, timezone } = response
  if (typeof lat !== 'number' || typeof lon !== 'number' || !isIanaTimeZone(timezone)) {
    return DEFAULT_PLANNABLE_HOURS
  }
  return plannableHours(daylightHours({ lat, lon }, date, timezone))
}

/** True for rows within the day's plannable hours that carry a known UV value. */
export function isPlannableHour(
  row: Pick<OpenMeteoHourlyRow, 'uv' | 'hour'>,
  hours: PlannableHours = DEFAULT_PLANNABLE_HOURS,
): boolean {
  return row.uv !== null && row.hour >= hours.first && row.hour <= hours.last
}

/** Distinct dates in the response, in order. */
export function forecastDates(rows: readonly Pick<OpenMeteoHourlyRow, 'date'>[]): string[] {
  return Array.from(new Set(rows.map(row => row.date))).sort()
}

export interface ForecastRequest {
  lat: number
  lon: number
  days: number
  hourly: readonly string[]
  current?: readonly string[]
}

/** Open-Meteo forecast URL for the given hourly and current variables. */
export function forecastUrl(
  { lat, lon, days, hourly, current }: ForecastRequest,
  base: string = OPEN_METEO_FORECAST_URL,
): string {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isInteger(days)) {
    throw new Error('Invalid forecast request')
  }
  const currentParam = current?.length ? `&current=${current.join(',')}` : ''
  return (
    `${base}?latitude=${lat}&longitude=${lon}` +
    `&hourly=${hourly.join(',')}${currentParam}&timezone=auto&forecast_days=${days}`
  )
}

/** Days of forecast the app asks for: the paid tier's horizon; lower tiers see fewer. */
export const APP_FORECAST_DAYS = 10

/**
 * The one forecast the app asks for at a place: ten days of hourly UV, temperature,
 * weather code, cloud cover, chance of rain and feels-like temperature (weather-fit.ts),
 * and the current reading. The forecast proxy fetches
 * exactly this and nothing else, so its cache serves every account at a place.
 */
export function appForecastRequest(lat: number, lon: number): ForecastRequest {
  return {
    lat,
    lon,
    days: APP_FORECAST_DAYS,
    hourly: SERIES,
    current: ['uv_index', 'temperature_2m', 'weathercode'],
  }
}

// ---- Providers -------------------------------------------------------------------------

/**
 * Where a forecast comes from. Every provider answers in Open-Meteo's response shape,
 * and every caller validates the answer with the same parser (parseOpenMeteoResponse),
 * so switching providers never changes how a forecast is read.
 */
export interface ForecastProvider {
  readonly name: string
  /** The HTTP request for a forecast: its URL and any headers. */
  request(forecast: ForecastRequest): { url: string; headers?: Record<string, string> }
}

/** Open-Meteo's free, non-commercial API, called directly. */
export const openMeteoFree: ForecastProvider = Object.freeze({
  name: 'open-meteo-free',
  request: (forecast: ForecastRequest) => ({ url: forecastUrl(forecast) }),
})

/**
 * Open-Meteo's commercial API: the customer host and the subscription's API key.
 * `base` is for tests against a local stand-in.
 */
export function openMeteoCommercial(
  apiKey: string,
  base: string = OPEN_METEO_CUSTOMER_FORECAST_URL,
): ForecastProvider {
  if (!apiKey) throw new Error('Open-Meteo API key is missing')
  return {
    name: 'open-meteo-commercial',
    request: forecast => ({
      url: `${forecastUrl(forecast, base)}&apikey=${encodeURIComponent(apiKey)}`,
    }),
  }
}

/**
 * Solara's forecast proxy (the `forecast` Function), which calls the commercial API with
 * the key kept on the server and caches per place and hour. It serves only the app's
 * forecast (appForecastRequest), so only the coordinates are sent. `appCheckToken` is
 * the App Check token the Function requires.
 */
export function solaraForecastProxy(
  functionsBaseUrl: string,
  appCheckToken: string,
): ForecastProvider {
  return {
    name: 'solara-proxy',
    request: ({ lat, lon }) => ({
      url: `${functionsBaseUrl.replace(/\/$/, '')}/forecast?lat=${lat}&lon=${lon}`,
      headers: { 'X-Firebase-AppCheck': appCheckToken },
    }),
  }
}

/**
 * Fetches a forecast from `provider` and validates it as Open-Meteo's answer. Rejects on
 * a timeout, a non-2xx status or a response without an hourly time series. The forecast
 * proxy uses it upstream, so nothing but Open-Meteo's fields ever reaches its cache. The
 * app uses fetchServedForecast alone, so only one of the two is in its first load.
 */
export async function fetchProviderForecast(
  provider: ForecastProvider,
  forecast: ForecastRequest,
  options: Omit<FetchJsonOptions, 'headers'> = {},
): Promise<OpenMeteoResponse> {
  const { url, headers } = provider.request(forecast)
  return parseOpenMeteoResponse(await fetchJson(url, { ...options, headers }))
}

/**
 * Like fetchProviderForecast, but keeps the proxy's marker for an earlier copy
 * (parseServedForecast), for the app, which tells people how old such a forecast is.
 */
export async function fetchServedForecast(
  provider: ForecastProvider,
  forecast: ForecastRequest,
  options: Omit<FetchJsonOptions, 'headers'> = {},
): Promise<ServedForecast> {
  const { url, headers } = provider.request(forecast)
  return parseServedForecast(await fetchJson(url, { ...options, headers }))
}

export interface FetchJsonOptions {
  timeoutMs?: number
  signal?: AbortSignal
  fetchImpl?: typeof fetch
  headers?: Record<string, string>
}

/**
 * GET a JSON document, aborting after `timeoutMs` or when `signal` aborts.
 * Rejects on a non-2xx status.
 */
export async function fetchJson(
  url: string,
  { timeoutMs = FETCH_TIMEOUT_MS, signal, fetchImpl, headers }: FetchJsonOptions = {},
): Promise<unknown> {
  const doFetch = fetchImpl ?? globalThis.fetch
  const controller = new AbortController()
  const timer = setTimeout(
    () => controller.abort(new Error(`Forecast request timed out after ${timeoutMs} ms`)),
    timeoutMs,
  )
  const forwardAbort = () => controller.abort(signal?.reason)
  if (signal) {
    if (signal.aborted) forwardAbort()
    else signal.addEventListener('abort', forwardAbort, { once: true })
  }
  try {
    const response = await doFetch(url, {
      signal: controller.signal,
      ...(headers ? { headers } : {}),
    })
    if (!response.ok) throw new Error(`Forecast request failed: ${response.status}`)
    return (await response.json()) as unknown
  } catch (error) {
    // Report the timeout or caller's reason rather than a generic AbortError.
    if (controller.signal.aborted && controller.signal.reason !== undefined) {
      throw controller.signal.reason
    }
    throw error
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', forwardAbort)
  }
}
