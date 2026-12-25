// The briefing's activity half: the lowest-UV window for the person's activities, whether
// the activity fits the burn time there, and the rain or heat that moved the window. Apart
// from briefing.ts, which tells the day without it, because it brings the planning rules
// along (windows, burn fit, rain and heat), and a plan without activities needs none of them.
import type { ActivityBriefing, BriefingActivity, BriefingHour, BriefingInput } from './briefing'
import { formatTemperature } from './conditions'
import { formatDuration } from './duration'
import m from './messages/briefing'
import { planningHours } from './planning-hours'
import {
  effectiveMaxUV,
  findWindows,
  lowestUVWindow,
  runsOn,
  summarizeWindow,
  type RecommendationWindow,
} from './recommendation'
import { bestFitIn } from './sun-safety'
import type { Daylight } from './sun-times'
import { timeRange } from './time-range'
import { weatherLimits, weatherSpans, weatherText } from './weather-fit'

interface ActivityPick {
  activity: BriefingActivity
  window: RecommendationWindow
}

/** The lowest window of each activity, trimmed to `from`; the best wins. */
function activityWindow(
  hourly: readonly BriefingHour[],
  activities: readonly BriefingActivity[],
  from: number,
  daylight: Daylight | null,
  weather = true,
): ActivityPick | null {
  let best: ActivityPick | null = null
  for (const activity of activities) {
    const duration = activity.durationMins ?? 0
    // Judged like the app's plans (planningHours): clouds counted once, shade and
    // surface, and the hours its rain and heat limits rule out skipped.
    const planned = planningHours(hourly, activity, weather)
    const windows = findWindows(
      planned,
      effectiveMaxUV(activity),
      duration,
      activity.preferredHours,
      daylight,
    ).flatMap(w => {
      const start = Math.max(w.from, from)
      if (w.to <= start || (w.to - start) * 60 < duration) return []
      return [start === w.from ? w : summarizeWindow(hourly, start, w.to)]
    })
    const window = lowestUVWindow(windows)
    if (window && (!best || window.avgUV < best.window.avgUV)) {
      best = { activity, window }
    }
  }
  return best
}

/**
 * The rain or heat that moved the lowest-UV window, or took it away: the first weather
 * span inside the window the UV alone would pick. Null when the weather changes nothing.
 */
function weatherChange(
  hourly: readonly BriefingHour[],
  activities: readonly BriefingActivity[],
  from: number,
  daylight: Daylight | null,
  best: ActivityPick | null,
) {
  const uvOnly = activityWindow(hourly, activities, from, daylight, false)
  if (!uvOnly) return null
  const same =
    best &&
    best.activity === uvOnly.activity &&
    best.window.from === uvOnly.window.from &&
    best.window.to === uvOnly.window.to
  if (same) return null
  return weatherSpans(hourly, weatherLimits(uvOnly.activity), [uvOnly.window])[0] ?? null
}

/** The day's briefing for the person's activities, or null when none runs that day. */
export function briefActivities({
  day,
  nowHour,
  activities,
  skinType,
  formatTime,
  formatTemp = celsius => formatTemperature(celsius, 'fahrenheit'),
  daylight = null,
}: BriefingInput & Required<Pick<BriefingInput, 'formatTime'>>): ActivityBriefing | null {
  const { hourly } = day
  const from = nowHour ?? -1
  const running = activities.filter(a => runsOn(a, day.date))
  if (!running.length) return null

  const best = activityWindow(hourly, running, from, daylight)
  // The window keeps to the activity's UV limit, yet unprotected skin can still burn
  // before the activity ends (REVIEW10 QA M3): judged where the window's UV is lowest, as
  // the skin gets it, so the line never speaks of a window the card shows fitting.
  const fit = best
    ? (bestFitIn(planningHours(hourly, best.activity), best.window, best.activity, skinType)?.fit ??
      null)
    : null
  let fitLine: string | null = null
  if (best && fit?.verdict === 'sunscreen')
    fitLine = m.fitSunscreen(
      best.activity.name,
      fit.spf,
      fit.reapplyMins === null ? null : formatDuration(fit.reapplyMins),
    )
  else if (best && fit?.verdict === 'too-long') fitLine = m.fitTooLong(best.activity.name, fit.spf)

  // Rain and heat are told only when they moved the window or took it away.
  const weather = weatherChange(hourly, running, from, daylight, best)
  const who = running.length === 1 ? running[0]!.name : m.yourActivities
  const left = from >= 0
  return {
    window: best && {
      activity: best.activity.name,
      spans: [{ from: best.window.from, to: best.window.to }],
    },
    fit,
    weather,
    windowLine: best
      ? // "Lowest", not "best": the dashboard's hero names the soonest slot, which can
        // be another window, and both must read as true at once.
        m.lowestWindow(
          best.activity.name,
          timeRange(formatTime(best.window.from), formatTime(best.window.to)),
        )
      : weather
        ? (weather.kind === 'rain' ? m.noWindowRain : m.noWindowHeat)(who, left)
        : m.noWindow(who, left),
    fitLine,
    weatherLine: weather && weatherText(weather, formatTime, formatTemp),
  }
}
