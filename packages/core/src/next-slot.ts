// The single "next actionable slot" calculation for a day.
//
// Every dashboard surface that recommends a time (the hero, the activity cards,
// "Best day this week" and the share buttons) goes through `planActivityDay`, so
// they can never disagree. A slot is actionable when it:
//   - starts no earlier than "now" on today (elapsed windows are dropped and a
//     window already under way is trimmed to start now),
//   - ends inside the forecast day the UV strip shows (the last hourly sample;
//     the engine in @solara/core already ends every window there),
//   - is long enough for the activity,
//   - lies in daylight: between the place's sunrise and sunset on that day (Solara plans
//     outdoor time in daylight only; the UV of 0 in the dark is not a "lower-UV slot"),
//   - skips hours with likely rain or too much heat for the activity (weather-fit.ts).
import type { HourlyForecast, SafeActivityWindow } from './forecast-days'
import { planningHours, planningUV } from './planning-hours'
import type { Activity } from './prefs'
import { effectiveMaxUV, lowestUVWindow, summarizeWindow, type SkinType } from './recommendation'
import type { Daylight } from './sun-times'
import { bestFitIn, burnFit, needsNoMore, peakUVIn, type BurnFit, type FitHour } from './sun-safety'
import { getActivityWindow } from './weather'
import type { BusyInterval, SlotRecommendation } from './scheduler'
import { recommendSlot } from './scheduler'
import { weatherIn, weatherLimits, weatherSpans, type WeatherSpan } from './weather-fit'

// In zoned-time.ts, so the web dashboard has it without this module, which it loads
// with the activity plan (components/dashboard/activity-plan.ts).
export { nowHourOf } from './zoned-time'

/**
 * Trim safe windows to what is still actionable: from `nowHour` (today; -1 for
 * other days), keeping only spans that still fit the activity. Trimmed windows
 * get their label and UV stats recomputed.
 */
export function actionableWindows(
  windows: SafeActivityWindow[],
  hourly: HourlyForecast[],
  durationMins: number,
  nowHour = -1,
): SafeActivityWindow[] {
  const result: SafeActivityWindow[] = []
  for (const w of windows) {
    const from = nowHour >= 0 ? Math.max(w.from, nowHour) : w.from
    if (w.to <= from || (w.to - from) * 60 < durationMins) continue
    result.push(from === w.from ? w : summarizeWindow(hourly, from, w.to))
  }
  return result
}

/** Lowest-average-UV window, ties broken toward the longer one, then the earlier one. */
export { lowestUVWindow }

export interface ActivityDayPlan {
  activity: Activity
  /** Actionable windows for the day, in time order. */
  windows: SafeActivityWindow[]
  /** The lowest-UV actionable window, or null. */
  bestWindow: SafeActivityWindow | null
  /**
   * The recommended slot (honoring time preference and calendar), or null. Its range of
   * starts holds only those that need no more protection than `fit` says (startsLikeSlot).
   */
  slot: SlotRecommendation | null
  /** True when the recommended slot starts now (today only). */
  startsNow: boolean
  /** True when the day had matching windows but all of them have already passed. */
  elapsed: boolean
  /**
   * True when the activity's preferred hours leave too little daylight for it on this
   * day (a 5-7am run in winter): it gets no slot because of the dark, not the UV.
   */
  hoursInDark: boolean
  /** Share of the day's daylight hours under the activity's limit (for context). */
  pctDaySafe: number
  /** Burn estimate at the activity's planning UV limit. */
  burnMins: number | null
  /**
   * Whether the activity fits the burn time (sun-safety.ts burnFit, ROADMAP item 56): in
   * its recommended slot, or where the UV is lowest in its best window when it has no
   * slot. Null without either.
   */
  fit: BurnFit | null
  /**
   * When `fit` is 'too-long': the first stretch of the day's windows where it fits, with
   * sunscreen at most, other than the slot itself; else null.
   */
  fitMove: { from: number; to: number } | null
  /**
   * For each of `windows`: it holds only if the forecast clouds do (the activity
   * accounts for cloud cover and a clear sky would put an hour over its limit).
   */
  cloudDependent: boolean[]
  /**
   * The hours the UV alone would have offered that likely rain or too much heat takes
   * away (weather-fit.ts weatherSpans); empty when the weather changes nothing.
   */
  weather: WeatherSpan[]
  /** True when the weather moved the recommended slot, or took it away. */
  weatherMoved: boolean
}

/**
 * Whether a window for a cloud-sensitive activity holds only under the forecast's
 * clouds: some hour in it would be over the limit under a clear sky.
 */
export function needsClouds(
  win: { from: number; to: number },
  hourly: HourlyForecast[],
  activity: Activity,
): boolean {
  if (!activity.cloudSensitive) return false
  const clearSky = { ...activity, cloudSensitive: false }
  const limit = effectiveMaxUV(activity)
  return hourly.some(
    h => h.hour >= Math.floor(win.from) && h.hour < win.to && planningUV(h, clearSky) > limit,
  )
}

/** Whether the activity's preferred hours overlap the day's daylight for less than its duration. */
function hoursInDark(activity: Activity, daylight: Daylight | null): boolean {
  const hours = activity.preferredHours
  if (!hours || !daylight) return false
  const overlap = Math.min(hours.to, daylight.to) - Math.max(hours.from, daylight.from)
  return overlap * 60 < Math.max(activity.durationMins, 1)
}

export interface PlanOptions {
  /** Fractional current hour for today (see nowHourOf); -1 for any other day. */
  nowHour?: number
  /** Calendar busy blocks for the day. */
  busy?: BusyInterval[]
  /**
   * The day's hours with the sun up (DayWeather.daylight): no slot starts before sunrise
   * or ends after sunset, though the UV there is 0. Null when the place is unknown.
   */
  daylight?: Daylight | null
}

/**
 * Whether the activity fits the burn time in a slot of a day with these hours: what its
 * card, and the calendar event made from the slot, say it needs (sunscreen.ts burnFitText).
 */
export function slotFit(
  hourly: HourlyForecast[],
  activity: Activity,
  slot: Pick<SlotRecommendation, 'start' | 'end'>,
  skinType: SkinType,
): BurnFit {
  const planned = planningHours(hourly, activity)
  return burnFit(activity, peakUVIn(planned, slot.start, slot.end), skinType)
}

/**
 * The slot's range of starts, cut to those from which the activity needs no more protection
 * than in the slot (sun-safety.ts needsNoMore): the ones to offer beside its advice
 * (slotFit). recommendSlot's own range is where the plan's UV limit holds, and with
 * sunscreen that can be UV 10.
 */
export function startsLikeSlot(
  hourly: HourlyForecast[],
  activity: Activity,
  slot: SlotRecommendation,
  skinType: SkinType,
): Pick<SlotRecommendation, 'earliestStart' | 'latestStart'> {
  const planned = planningHours(hourly, activity)
  const fitIn = (from: number, to: number) =>
    burnFit(activity, peakUVIn(planned, from, to), skinType)
  const inSlot = fitIn(slot.start, slot.end)
  let { earliestStart, latestStart } = slot
  for (const { hour } of planned) {
    if (needsNoMore(fitIn(hour, hour + 1), inSlot)) continue
    if (hour < slot.start) earliestStart = Math.max(earliestStart, hour + 1)
    else latestStart = Math.min(latestStart, hour - (slot.end - slot.start))
  }
  return { earliestStart, latestStart }
}

/** The one recommendation for an activity on one day. */
export function planActivityDay(
  hourly: HourlyForecast[],
  activity: Activity,
  skinType: SkinType,
  { nowHour = -1, busy = [], daylight = null }: PlanOptions = {},
): ActivityDayPlan {
  const { allWindows, pctDaySafe, burnMins } = getActivityWindow(
    hourly,
    activity,
    -1,
    skinType,
    daylight,
  )
  const windows = actionableWindows(allWindows, hourly, activity.durationMins, nowHour)
  const recommended = recommendSlot(
    windows,
    busy,
    activity.durationMins,
    activity.timePreference ?? 'earliest',
    -1,
    hourly,
  )
  const slot = recommended && {
    ...recommended,
    ...startsLikeSlot(hourly, activity, recommended, skinType),
  }
  const weather = weatherEffect(hourly, activity, skinType, slot, { nowHour, busy, daylight })
  const bestWindow = lowestUVWindow(windows)
  const planned = planningHours(hourly, activity)
  const fit = slot
    ? slotFit(hourly, activity, slot, skinType)
    : bestWindow
      ? (bestFitIn(planned, bestWindow, activity, skinType)?.fit ?? null)
      : null
  const elapsed =
    nowHour >= 0 &&
    windows.length === 0 &&
    actionableWindows(allWindows, hourly, activity.durationMins).length > 0
  return {
    activity,
    windows,
    bestWindow,
    slot,
    startsNow: !!slot && nowHour >= 0 && slot.start <= nowHour,
    elapsed,
    hoursInDark: hoursInDark(activity, daylight),
    pctDaySafe,
    burnMins,
    fit,
    fitMove:
      fit?.verdict === 'too-long' ? fitMove(planned, windows, activity, skinType, slot) : null,
    cloudDependent: windows.map(w => needsClouds(w, hourly, activity)),
    ...weather,
  }
}

/**
 * The first stretch of `windows` (in time order) where an activity too long for its slot
 * fits, with sunscreen at most: in each window, where its UV is lowest (bestFitIn).
 */
function fitMove(
  planned: readonly FitHour[],
  windows: readonly SafeActivityWindow[],
  activity: Activity,
  skinType: SkinType,
  slot: SlotRecommendation | null,
): { from: number; to: number } | null {
  for (const win of windows) {
    const placed = bestFitIn(planned, win, activity, skinType)
    if (placed && placed.fit.verdict !== 'too-long' && placed.from !== slot?.start)
      return { from: placed.from, to: placed.to }
  }
  return null
}

/** What the weather took from a day's plan: compared with the plan on UV alone. */
function weatherEffect(
  hourly: HourlyForecast[],
  activity: Activity,
  skinType: SkinType,
  slot: SlotRecommendation | null,
  { nowHour, busy, daylight }: Required<PlanOptions>,
): Pick<ActivityDayPlan, 'weather' | 'weatherMoved'> {
  const limits = weatherLimits(activity)
  if (!hourly.some(h => weatherIn(h, limits))) return { weather: [], weatherMoved: false }
  const uvOnly = getActivityWindow(hourly, activity, -1, skinType, daylight, { weather: false })
  const uvWindows = actionableWindows(uvOnly.allWindows, hourly, activity.durationMins, nowHour)
  const weather = weatherSpans(hourly, limits, uvWindows)
  if (!weather.length) return { weather, weatherMoved: false }
  const uvSlot = recommendSlot(
    uvWindows,
    busy,
    activity.durationMins,
    activity.timePreference ?? 'earliest',
    -1,
    hourly,
  )
  return { weather, weatherMoved: uvSlot?.start !== slot?.start || uvSlot?.end !== slot?.end }
}

/**
 * The hero pick for a day: the activity whose recommended slot starts soonest
 * (ties keep the user's activity order). Null when no activity has a slot.
 */
export function soonestPlan(plans: ActivityDayPlan[]): ActivityDayPlan | null {
  let best: ActivityDayPlan | null = null
  for (const p of plans) {
    if (!p.slot) continue
    if (!best || p.slot.start < best.slot!.start) best = p
  }
  return best
}
