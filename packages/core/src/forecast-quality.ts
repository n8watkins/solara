// How much to trust a forecast day, and how much its clouds lower UV. Shared so the
// dashboard, the week view and later alerts word it the same way. The UV every planner
// judges an hour by is in planning-hours.ts.
//
// Open-Meteo's `uv_index` already accounts for the forecast clouds;
// `uv_index_clear_sky` is the same hour under a cloudless sky. The gap between the
// two is what the forecast clouds take off, and clouds are among the least
// predictable parts of a forecast, so the clear-sky value is what to expect if
// the sky stays clear.

import m from './messages/core'
import { formatUV } from './uv-scale'

/**
 * Forecast confidence by lead time: the first three days (today, tomorrow and the
 * day after) are 'high', days 4-6 'fair' and day 7 on 'low'. It reflects how far ahead
 * the day was when its forecast was fetched (an old forecast's today is not a new one's),
 * not this forecast's own spread, which the provider does not give.
 */
export type ForecastConfidence = 'high' | 'fair' | 'low'

/** Days from the fetch (0 = the same day) up to which confidence stays high. */
export const HIGH_CONFIDENCE_DAYS = 3
/** Days from the fetch up to which confidence is fair; later days are low. */
export const FAIR_CONFIDENCE_DAYS = 6

export function forecastConfidence(daysAhead: number): ForecastConfidence {
  if (daysAhead < HIGH_CONFIDENCE_DAYS) return 'high'
  if (daysAhead < FAIR_CONFIDENCE_DAYS) return 'fair'
  return 'low'
}

/** One line on a fair or low confidence day; null for high confidence. */
export function confidenceNote(confidence: ForecastConfidence): string | null {
  if (confidence === 'fair') return m.confidenceFair
  if (confidence === 'low') return m.confidenceLow
  return null
}

/** The smallest gap, in whole UV index points, worth telling. Smaller gaps are noise. */
export const CLOUD_EFFECT_MIN = 2

export interface CloudEffect {
  /** The day's peak forecast UV, with clouds. */
  uv: number
  /** The day's peak clear-sky UV. */
  clearSky: number
}

/**
 * How much the forecast clouds lower a day's peak; null when the provider gave no
 * clear-sky value or the gap is under CLOUD_EFFECT_MIN whole UV index points (smaller
 * gaps are noise). The values are the peaks as forecast, so the note quotes the same
 * peak as the rest of the app.
 */
export function cloudEffect(
  hourly: readonly { uv: number; clearSkyUV?: number | null }[],
): CloudEffect | null {
  let uv = -Infinity
  let clearSky = -Infinity
  for (const hour of hourly) {
    uv = Math.max(uv, hour.uv)
    if (typeof hour.clearSkyUV === 'number') clearSky = Math.max(clearSky, hour.clearSkyUV)
  }
  if (!Number.isFinite(uv) || !Number.isFinite(clearSky)) return null
  return Math.round(clearSky) - Math.round(uv) >= CLOUD_EFFECT_MIN ? { uv, clearSky } : null
}

/** "Clouds may cut UV to 4.3 from a clear-sky 6.8". */
export function cloudNote({ uv, clearSky }: CloudEffect): string {
  return m.cloudNote(formatUV(uv), formatUV(clearSky))
}

/**
 * One hour of forecast: its mean UV with the forecast clouds, and under a clear sky when
 * known, and the highest each reaches within the hour (hourlyValues in forecast.ts).
 */
export interface SkyHour {
  uv: number
  clearSkyUV?: number | null
  highUV?: number | null
  clearSkyHighUV?: number | null
}

/**
 * The sky UV an activity plans on for one hour. `uv` already includes the forecast
 * clouds, so an activity that accounts for cloud cover plans on it as it is (counting
 * the clouds once); any other activity plans as if the sky were clear, which stays
 * safe when forecast clouds break up. Without a clear-sky value (an older cached
 * forecast) it falls back to `uv`.
 */
export function skyUV(hour: SkyHour, cloudSensitive?: boolean | null): number {
  if (cloudSensitive || typeof hour.clearSkyUV !== 'number') return hour.uv
  return Math.max(hour.uv, hour.clearSkyUV)
}

/**
 * The highest sky UV within the hour, clouds counted as in skyUV. While the sun climbs or
 * sinks the UV passes well above the hour's mean, and a limit or a burn time judged by the
 * mean would call a rising morning safe too long. Without the highs, skyUV.
 */
export function skyHighUV(hour: SkyHour, cloudSensitive?: boolean | null): number {
  return Math.max(
    skyUV(hour, cloudSensitive),
    hour.highUV ?? 0,
    cloudSensitive ? 0 : (hour.clearSkyHighUV ?? 0),
  )
}
