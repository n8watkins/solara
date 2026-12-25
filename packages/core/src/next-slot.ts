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
import {
  bestFitIn,
  burnFit,
  peakUVIn,
  type FitActivity,
  type FitHour,
  type TimeFit,
} from './sun-safety'
import { getActivityWindow } from './weather'
import type { BusyInterval, SlotRecommendation } from './scheduler'
import { recommendSlot, subtractBusy } from './scheduler'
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

/**
 * A recommended slot and whether the activity fits the burn time in it, so wherever the
 * slot goes (Plan ahead, the hero, a calendar event) it can say when it is too long. Its
 * range of starts leaves out those at which the activity would be too long.
 */
export interface PlannedSlot extends SlotRecommendation, TimeFit {}

/** A stretch of a day, in fractional hours. */
interface Span {
  from: number
  to: number
}

/** What a day's times are judged by: the hours as the activity plans them, for whom and around what. */
export interface FitBasis {
  hours: readonly FitHour[]
  skinType: SkinType
  busy: readonly BusyInterval[]
}

export interface ActivityDayPlan {
  activity: Activity
  /** Actionable windows for the day, in time order. */
  windows: SafeActivityWindow[]
  /** The lowest-UV actionable window, or null. */
  bestWindow: SafeActivityWindow | null
  /** The recommended slot (honoring time preference and calendar), or null. */
  slot: PlannedSlot | null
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
   * Whether the activity fits the burn time (TimeFit): in its recommended slot, or where
   * the UV is lowest in its best window when it has no slot. Null without either.
   */
  fit: TimeFit['fit'] | null
  fitMove: TimeFit['fitMove']
  /** What `fit` is judged by, for a time the plan did not pick itself (windowFit, eventFit). */
  basis: FitBasis
  /** The day's forecast the plan was made from. */
  hourly: HourlyForecast[]
  /** The earliest start it could offer (today); -1 on any other day. */
  nowHour: number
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
  const basis: FitBasis = { hours: planningHours(hourly, activity), skinType, busy }
  const recommended = recommendSlot(
    windows,
    busy,
    activity.durationMins,
    activity.timePreference ?? 'earliest',
    -1,
    hourly,
  )
  const slot = recommended && plannedSlot(activity, basis, recommended, windows)
  const weather = weatherEffect(hourly, activity, skinType, slot, { nowHour, busy, daylight })
  const bestWindow = lowestUVWindow(windows)
  const lowest = !slot && bestWindow ? bestFitIn(basis.hours, bestWindow, activity, skinType) : null
  const judged = slot ?? (lowest && timeFit(activity, basis, lowest, windows))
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
    fit: judged?.fit ?? null,
    fitMove: judged?.fitMove ?? null,
    basis,
    hourly,
    nowHour,
    cloudDependent: windows.map(w => needsClouds(w, hourly, activity)),
    ...weather,
  }
}

/**
 * Whether the activity fits the burn time over `span` (sun-safety.ts burnFit, ROADMAP item
 * 56) and, when it is too long, where it fits in the day's `windows`: in the span's own
 * first (an event is read on the day, when the morning's may have passed), then in time
 * order.
 */
export function timeFit(
  activity: FitActivity,
  basis: FitBasis,
  span: Span,
  windows: readonly Span[],
): TimeFit {
  const fit = burnFit(activity, peakUVIn(basis.hours, span.from, span.to), basis.skinType)
  if (fit.verdict !== 'too-long') return { fit, fitMove: null }
  const own = windows.filter(w => w.from < span.to && span.from < w.to)
  return { fit, fitMove: fittingStretch(activity, basis, [...own, ...windows]) }
}

/**
 * The first free stretch of `windows`, in their order, where the activity fits with
 * sunscreen at most: in each, where its UV is lowest (bestFitIn).
 */
function fittingStretch(
  activity: FitActivity,
  { hours, skinType, busy }: FitBasis,
  windows: readonly Span[],
): Span | null {
  for (const win of windows) {
    for (const [from, to] of subtractBusy(win.from, win.to, busy)) {
      const placed = bestFitIn(hours, { from, to }, activity, skinType)
      if (placed && placed.fit.verdict !== 'too-long') return { from: placed.from, to: placed.to }
    }
  }
  return null
}

function plannedSlot(
  activity: Activity,
  basis: FitBasis,
  slot: SlotRecommendation,
  windows: readonly SafeActivityWindow[],
): PlannedSlot {
  return {
    ...slot,
    ...startsThatFit(activity, basis, slot),
    ...timeFit(activity, basis, { from: slot.start, to: slot.end }, windows),
  }
}

/**
 * The slot's range of starts, cut at the nearest hours whose UV would make the activity too
 * long: "start anytime 6am-8am" rather than up to the end of the window. Only the slot's own
 * start when the activity is too long there.
 */
function startsThatFit(
  activity: Activity,
  { hours, skinType }: FitBasis,
  slot: SlotRecommendation,
): Pick<SlotRecommendation, 'earliestStart' | 'latestStart'> {
  let { earliestStart, latestStart } = slot
  for (const h of hours) {
    const uv = peakUVIn([h], h.hour, h.hour + 1)
    if (burnFit(activity, uv, skinType).verdict !== 'too-long') continue
    if (h.hour + 1 <= slot.start) earliestStart = Math.max(earliestStart, h.hour + 1)
    else if (h.hour >= slot.end) {
      latestStart = Math.min(latestStart, slot.start + (h.hour - slot.end))
    } else return { earliestStart: slot.start, latestStart: slot.start }
  }
  // Less than a minute apart is one start (rounding, in a gap exactly as long as the activity).
  return latestStart - earliestStart < 1 / 60
    ? { earliestStart: slot.start, latestStart: slot.start }
    : { earliestStart, latestStart }
}

/**
 * The fit anywhere in one of the plan's windows: judged at the window's highest UV, so the
 * activity is too long in it as soon as it is at one start.
 */
export function windowFit({ activity, basis, windows }: ActivityDayPlan, win: Span): TimeFit {
  return timeFit(activity, basis, win, windows)
}

/**
 * The fit of a calendar event of the activity, for as long as the event is: at its own time,
 * or `at` the one it would move to. A connected calendar counts the event as busy; its own
 * time is free for the move named here. Null once that time is over.
 */
export function eventFit(
  { activity, basis, windows, nowHour }: ActivityDayPlan,
  event: Span,
  at: Span = event,
): TimeFit | null {
  if (at.to <= nowHour) return null
  const durationMins = (at.to - at.from) * 60
  const own = [{ start: event.from, end: event.to }]
  const busy = basis.busy.flatMap(({ start, end }) =>
    subtractBusy(start, end, own).map(([from, to]) => ({ start: from, end: to })),
  )
  return timeFit({ ...activity, durationMins }, { ...basis, busy }, at, windows)
}

/**
 * The slot a window's own calendar button adds: where the activity's time preference puts it
 * in that window.
 */
export function slotInWindow(
  { activity, basis, windows, hourly }: ActivityDayPlan,
  win: SafeActivityWindow,
): PlannedSlot | null {
  const { durationMins, timePreference = 'earliest' } = activity
  const slot = recommendSlot([win], [], durationMins, timePreference, -1, hourly)
  return slot && plannedSlot(activity, basis, slot, windows)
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
