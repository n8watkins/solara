// Pro alerts: when each one is due and what it says. Pure and deterministic, so the
// scheduled `alerts` Function (functions/src/notifications/alerts.ts), its tests and
// any future client (the mobile app) agree on every decision.
//
// - The morning alert goes out once per local day, in the two hours from the hour the
//   person picked (notificationHour, 5-10). Quiet hours do not apply to it: its hour
//   is the person's own choice.
// - The UV alert goes out at most once per local day, when today's UV index reaches the
//   person's threshold: from an hour before it does until it drops below again, outside
//   quiet hours. The times are worked out as for all protection advice (protection.ts),
//   under a clear sky, so they match the briefing and the daily UV push.
import { formatClock12 } from './clock'
import m from './messages/server'
import { dailyBriefing } from './daily-briefing'
import { uvSpanAtOrAbove } from './protection'
import { peakHour } from './uv-peak'
import { formatUV } from './uv-scale'
import type { ExposureSetting } from './exposure'
import { isSkinType, type PreferredHours, type SkinType } from './recommendation'
import { NOTIFICATION_HOUR, QUIET_HOURS, UV_ALERT_THRESHOLD } from './prefs'
import type { Daylight } from './sun-times'
import { formatTemperature, type WeatherHour, type WeatherSetting } from './weather-fit'
import { isoDateOf, wallClockAt } from './zoned-time'

/**
 * The kinds of alert, each sent at most once per local day: Pro's morning and UV alerts,
 * and the daily UV push for Free accounts (daily-uv.ts).
 */
export const ALERT_KINDS = Object.freeze(['morning', 'uv', 'basic'] as const)
export type AlertKind = (typeof ALERT_KINDS)[number]

/** How long after the chosen hour a morning alert may still go out. */
export const MORNING_ALERT_WINDOW_HOURS = 2
/** How long before the UV first reaches the threshold the UV alert may go out. */
export const UV_ALERT_LEAD_HOURS = 1

/** A moment in a place's own time zone: its date and fractional hour (7.5 is 7:30). */
export interface LocalTime {
  date: string
  hour: number
}

/** The local date and time of `now` in an IANA time zone, or null for an unknown zone. */
export function localTime(now: Date, timeZone: string): LocalTime | null {
  try {
    const local = wallClockAt(now.getTime(), timeZone)
    return { date: isoDateOf(local), hour: local.hour + local.minute / 60 }
  } catch {
    return null
  }
}

/** The morning hour a stored value stands for: a whole hour from 5 to 10, default 7. */
export function morningHour(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(NOTIFICATION_HOUR.max, Math.max(NOTIFICATION_HOUR.min, Math.round(value)))
    : NOTIFICATION_HOUR.default
}

/** Whether the morning alert is due at this local hour. */
export function morningAlertDue(localHour: number, notificationHour: unknown): boolean {
  const from = morningHour(notificationHour)
  return localHour >= from && localHour < from + MORNING_ALERT_WINDOW_HOURS
}

/** The UV alert threshold a stored value stands for, or null when the alert is off. */
export function uvAlertThreshold(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  const index = Math.round(value)
  return index < UV_ALERT_THRESHOLD.min ? null : Math.min(UV_ALERT_THRESHOLD.max, index)
}

export interface QuietHours {
  from: number
  to: number
}

/** The quiet hours a stored value stands for: valid whole hours, or the default. */
export function quietHours(value: unknown): QuietHours {
  const raw = value as { from?: unknown; to?: unknown } | null | undefined
  const hour = (input: unknown) =>
    typeof input === 'number' && Number.isInteger(input) && input >= 0 && input <= 23 ? input : null
  const from = hour(raw?.from)
  const to = hour(raw?.to)
  return from === null || to === null ? { ...QUIET_HOURS.default } : { from, to }
}

/** Whether a fractional local hour falls in quiet hours ([from, to), across midnight if needed). */
export function inQuietHours(localHour: number, quiet: QuietHours): boolean {
  if (quiet.from === quiet.to) return false
  return quiet.from < quiet.to
    ? localHour >= quiet.from && localHour < quiet.to
    : localHour >= quiet.from || localHour < quiet.to
}

/** One forecast hour of the alert's day, in local time, with its rain chance and feels-like. */
export interface AlertHour extends Partial<WeatherHour> {
  hour: number
  uv: number
  /** UV under a clear sky, when the forecast has it: morning plans count clouds once (planningUV). */
  clearSkyUV?: number | null
  /** The highest UV within the hour, and under a clear sky (SkyHour). */
  highUV?: number | null
  clearSkyHighUV?: number | null
}

/** When today's UV is at or above a threshold. */
export interface UvAlertPlan {
  threshold: number
  /** Fractional local hour the UV index first reaches the threshold (uvSpanAtOrAbove). */
  from: number
  /** Fractional local hour it last drops below it. */
  to: number
  /** The highest forecast UV in that time and the whole hour nearest it (peakHour in uv-peak.ts). */
  peak: { uv: number; hour: number }
}

/**
 * When the UV index reaches `threshold` today (5.6 already reads as 6, as on the
 * dashboard's scale), or null when it stays below all day, even under a clear sky. The
 * peak is the highest forecast UV inside that time.
 */
export function planUvAlert(hourly: readonly AlertHour[], threshold: number): UvAlertPlan | null {
  const span = uvSpanAtOrAbove(hourly, threshold)
  if (!span) return null
  const inside = hourly.filter(
    h => Number.isFinite(h.uv) && h.hour + 1 > span.from && h.hour < span.to,
  )
  const peak = inside.reduce<AlertHour | null>((max, h) => (!max || h.uv > max.uv ? h : max), null)
  if (!peak) return null
  return {
    threshold,
    from: span.from,
    to: span.to,
    peak: { uv: peak.uv, hour: peakHour(hourly, peak.hour) },
  }
}

/** Whether the UV alert is due at this local hour. */
export function uvAlertDue(plan: UvAlertPlan, localHour: number, quiet: QuietHours): boolean {
  return (
    localHour >= plan.from - UV_ALERT_LEAD_HOURS &&
    localHour < plan.to &&
    !inQuietHours(localHour, quiet)
  )
}

export interface AlertMessage {
  title: string
  body: string
}

/** "6am", "6:30am", "12pm", or "06:30" on a 24-hour clock. */
export function formatAlertTime(hours: number, clock: '12h' | '24h' = '12h'): string {
  const total = Math.round(hours * 60)
  const hour = Math.floor(total / 60) % 24
  const minute = total % 60
  if (clock === '24h') return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
  return formatClock12(hours)
}

/** The parts of an activity the morning alert plans with (with its rain and heat limits). */
export interface AlertActivity extends WeatherSetting {
  name: string
  icon?: string | null
  maxUV?: number | null
  sunscreen?: boolean | null
  durationMins?: number | null
  preferredHours?: PreferredHours | null
  daysOfWeek?: readonly number[] | null
  cloudSensitive?: boolean | null
  shade?: ExposureSetting['shade']
  surface?: ExposureSetting['surface']
}

export interface MorningAlertInput {
  /** The local date the alert covers. */
  date: string
  city: string
  /** That day's daytime hours with a known UV, in order. */
  hourly: readonly AlertHour[]
  activities: readonly AlertActivity[]
  skinType: unknown
  clock?: '12h' | '24h'
  /** The unit for a heat note ("feels like 97°F"); default Fahrenheit. */
  temperature?: 'celsius' | 'fahrenheit'
  /** The day's hours with the sun up at the place (daylightHours): no window in the dark. */
  daylight?: Daylight | null
}

/**
 * The morning alert, from the daily briefing (`dailyBriefing`, briefing.ts): the title
 * names its lowest-UV window and the activity it suits, and the body is its text,
 * so the dashboard card, a share and this push say the same.
 */
export function morningAlertMessage(input: MorningAlertInput): AlertMessage {
  const time = (hours: number) => formatAlertTime(hours, input.clock)
  const skinType: SkinType = isSkinType(input.skinType) ? input.skinType : 'fair'
  const city = input.city.trim() || m.yourArea
  const briefing = dailyBriefing({
    day: { date: input.date, hourly: input.hourly },
    dayLabel: m.morningDay(city),
    activities: input.activities,
    skinType,
    formatTime: time,
    formatTemp: celsius => formatTemperature(celsius, input.temperature ?? 'fahrenheit'),
    daylight: input.daylight,
  })
  const body = `${briefing.text} ${m.recheck}`
  const span = briefing.window?.spans[0]
  const name = briefing.window?.activity
  if (!span || !name) return { title: m.morningTitle(city), body }
  const icon = input.activities.find(activity => activity.name === name)?.icon || '☀️'
  return { title: m.morningWindowTitle(icon, name, time(span.from), time(span.to)), body }
}

export interface UvAlertInput {
  plan: UvAlertPlan
  city: string
  /** The local hour the alert goes out. */
  localHour: number
  clock?: '12h' | '24h'
}

/** The UV alert: when the UV reaches the threshold, until when, and the peak. */
export function uvAlertMessage({ plan, city, localHour, clock }: UvAlertInput): AlertMessage {
  const time = (hours: number) => formatAlertTime(hours, clock)
  const place = city.trim() || m.yourArea
  return {
    title:
      localHour < plan.from
        ? m.uvSoonTitle(plan.threshold, time(plan.from))
        : m.uvNowTitle(plan.threshold),
    body: m.uvBody(
      place,
      plan.threshold,
      time(plan.to),
      formatUV(plan.peak.uv),
      time(plan.peak.hour),
    ),
  }
}
