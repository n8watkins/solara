// The hours as an activity plans them: the UV each is judged by and the hours its rain and
// heat limits rule out. Every planner (the app, the briefing, the morning alert and the
// calendar feed) builds its hours here, so they all count clouds the same way and skip the
// same hours. Apart from forecast-quality.ts, which the first screen needs without it.
import { exposedUV, type ExposureSetting } from './exposure'
import { skyHighUV, type SkyHour } from './forecast-quality'
import { weatherIn, weatherLimits, type WeatherHour, type WeatherSetting } from './weather-fit'

/**
 * The UV one hour is planned against for an activity: the highest sky UV in it (clouds
 * counted once, see skyHighUV) through the activity's shade and surface (exposure.ts). Every
 * surface that plans windows (the app, the calendar feed, the briefing) uses it.
 */
export function planningUV(
  hour: SkyHour,
  activity: { cloudSensitive?: boolean | null } & ExposureSetting,
): number {
  return exposedUV(skyHighUV(hour, activity.cloudSensitive), activity)
}

/** The parts of an activity that decide how it plans each hour. */
export type PlanningActivity = { cloudSensitive?: boolean | null } & ExposureSetting &
  WeatherSetting

/**
 * Each hour as an activity plans it: the UV it is judged by (planningUV) and, unless
 * `weather` is false, `blocked` when likely rain or too much heat rules the hour out for
 * it (weather-fit.ts).
 */
export function planningHours<H extends SkyHour & Partial<WeatherHour>>(
  hourly: readonly H[],
  activity: PlanningActivity,
  weather = true,
): (H & { planningUV: number; blocked?: true })[] {
  const limits = weather ? weatherLimits(activity) : null
  return hourly.map(h => ({
    ...h,
    planningUV: planningUV(h, activity),
    ...(limits && weatherIn(h, limits) && { blocked: true as const }),
  }))
}
