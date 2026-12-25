// The forecast shapes the planning modules work on (planner, next slot, scheduler and the
// day views): hourly UV and weather for one forecast day, in the place's own time zone.
// The web app re-exports them from lib/types.ts; a native client uses the same ones.
import type { Activity } from './prefs'
import type { RecommendationWindow } from './recommendation'
import type { Daylight } from './sun-times'

export interface HourlyForecast {
  date?: string
  hour: number
  /** Mean UV from this hour to the next, forecast clouds included. */
  uv: number
  /** Air temperature in Celsius; convert only for display. */
  tempC: number
  condition: string
  cloudCover?: number // % cloud cover (0-100); used by cloud-sensitive exposure
  /** UV under a cloudless sky (never below `uv`, which includes the forecast clouds). */
  clearSkyUV?: number
  /**
   * The highest UV expected within the hour, clouds included (hourlyValues in forecast.ts):
   * what plans and burn times are judged by. Absent, `uv` stands in for it.
   */
  highUV?: number
  /** The same under a cloudless sky. */
  clearSkyHighUV?: number
  /** Chance of rain in the hour, percent (weather-fit.ts); absent in older forecasts. */
  rainChance?: number
  /** Feels-like temperature in Celsius (weather-fit.ts); absent in older forecasts. */
  feelsC?: number
}

/** One forecast day as fetched: the provider's local date and its daytime hours. */
export interface ForecastDay {
  dateStr: string
  hourly: HourlyForecast[]
}

/** A forecast day labeled for display ("Today", "Tomorrow", "Wed, Jun 17"). */
export interface DayWeather extends ForecastDay {
  label: string
  /** How many days before this day its forecast was fetched (forecastConfidence). */
  leadDays?: number
  /**
   * The day's hours with the sun up at the forecast's place (daylightHours in
   * sun-times.ts), which bound every slot offered on it; absent or null when the place
   * is unknown.
   */
  daylight?: Daylight | null
}

export type SafeActivityWindow = RecommendationWindow

export interface ActivityWindow {
  activity: Activity
  bestWindow: { from: number; to: number } | null
  allWindows: SafeActivityWindow[]
  safeNow: boolean
  pctDaySafe: number
  burnMins: number | null
}
