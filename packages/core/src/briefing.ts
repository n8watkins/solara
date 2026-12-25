// The daily briefing: one day's UV "at a glance" as short sentences, built only
// from the forecast and the person's plan. It is deterministic (the same input
// always gives the same words) and free of Firebase, browser and Node-only APIs,
// so the dashboard card, a share and a future morning push all say the same.
//
// This module tells the day itself; the sentences about the person's activities come
// from briefing-activities.ts, which the caller hands to composeBriefing. Importing it
// here would put the whole planning engine in the web app's first load.
import { formatClock12 } from './clock'
import type { ExposureSetting } from './exposure'
import { cloudEffect, type CloudEffect } from './forecast-quality'
import m from './messages/briefing'
import type { PreferredHours } from './recommendation'
import { burnMins, type SkinType } from './skin'
import { peakHour } from './uv-peak'
import { formatUV, uvLabel } from './uv-scale'
import {
  PROTECT_FROM_UV,
  SHADE_FROM_UV,
  protectionWindow,
  shadeWindow,
  type ProtectionWindow,
} from './protection'
import type { Daylight } from './sun-times'
import type { BurnFit } from './sun-safety'
import type { WeatherHour, WeatherSetting, WeatherSpan } from './weather-fit'

/** One forecast hour of the briefed day (local hour, forecast UV, rain and heat). */
export interface BriefingHour extends Partial<WeatherHour> {
  hour: number
  uv: number
  /** UV under a clear sky, when the forecast has it (see skyUV). */
  clearSkyUV?: number | null
}

/** A forecast day: its local date and daytime hours in order. */
export interface BriefingDay {
  date: string
  hourly: readonly BriefingHour[]
}

/** The parts of an activity the briefing plans with. */
export interface BriefingActivity extends WeatherSetting {
  name: string
  maxUV?: number | null
  sunscreen?: boolean | null
  durationMins?: number | null
  preferredHours?: PreferredHours | null
  daysOfWeek?: readonly number[] | null
  /** Plan with the forecast's clouds instead of a clear sky (see skyUV). */
  cloudSensitive?: boolean | null
  shade?: ExposureSetting['shade']
  surface?: ExposureSetting['surface']
}

// The thresholds in words (REVIEW5 L5): the bands read the whole-number index (WHO), so
// a forecast of 2.8 shows in a Moderate chip; copy that said "when UV is 3 or more"
// beside it read as a contradiction. Naming the bands, as the chips do, never does.
// In a sentence the band names are lower case ("while UV is moderate or higher").
// Read when the text is built, in the active language.
const band = (uv: number) => uvLabel(uv).toLowerCase()
/** "moderate or higher": UV from PROTECT_FROM_UV on. */
const protectText = () => m.orHigher(band(PROTECT_FROM_UV))
/** "low": UV below PROTECT_FROM_UV. */
const belowProtect = () => band(PROTECT_FROM_UV - 1)
/** "very high or extreme": UV from SHADE_FROM_UV on. */
const shadeText = () => m.orBand(band(SHADE_FROM_UV), band(11))
const NBSP = '\u00a0'
/** Below this the sun is down or UV is negligible (no burn estimate). */
const SUN_UP_UV = 0.5

/**
 * The day a briefing covers: today until today is over, then tomorrow, so the night
 * briefs the next day. `todayOver` is whether the sun has set at the place
 * (sun-times.ts), the same notion the dashboard's hero uses; without it, today is over
 * once no UV is left from `nowHour` on. Falls back to today when there is no tomorrow.
 */
export function briefingDay(
  today: BriefingDay,
  tomorrow: BriefingDay | null | undefined,
  nowHour: number,
  todayOver?: boolean | null,
): { day: BriefingDay; which: 'today' | 'tomorrow' } {
  const over = todayOver ?? !today.hourly.some(h => h.hour + 1 > nowHour && h.uv >= SUN_UP_UV)
  if (!over || !tomorrow?.hourly.length) return { day: today, which: 'today' }
  return { day: tomorrow, which: 'tomorrow' }
}

export interface BriefingInput {
  day: BriefingDay
  /** "Today", "Tomorrow" or a date label; starts the one-paragraph text. */
  dayLabel: string
  /**
   * Fractional local hour of "now" when `day` is today: windows and advice cover
   * only the rest of the day, and a passed peak is told in the past tense.
   * Omit for any other day.
   */
  nowHour?: number | null
  activities: readonly BriefingActivity[]
  skinType: SkinType
  /** Formats a fractional local hour ("6:45am"); default 12-hour. */
  formatTime?: (hours: number) => string
  /** Formats a Celsius temperature ("97°F"); default Fahrenheit. */
  formatTemp?: (celsius: number) => string
  /**
   * The day's hours with the sun up (sun-times.ts daylightHours): windows and low-UV
   * spans stay inside them, never in the dark. Omit when the place is unknown.
   */
  daylight?: Daylight | null
}

export interface BriefingWindow {
  /** The activity it suits, or null for the general low-UV hours (no activity runs that day). */
  activity: string | null
  /** Lower-UV spans, earliest first: one for an activity, up to two for low UV in general. */
  spans: { from: number; to: number }[]
}

export interface DailyBriefing {
  date: string
  /** The day's highest UV and the hour nearest it; null when UV stays near zero all day. */
  peak: { uv: number; hour: number; passed: boolean } | null
  /** Null when no activity, or no low-UV hour, fits the rest of the day. */
  window: BriefingWindow | null
  /** Minutes to a burn at the peak for the skin type; null without a peak or once it has passed. */
  burnMins: number | null
  /**
   * How much the forecast clouds lower the coming peak, when worth telling (cloudEffect);
   * the peak line then says what UV reaches if the sky clears. Null otherwise.
   */
  cloud: CloudEffect | null
  /** The rain or heat that moved the activity window or took it away (lines.weather), or null. */
  weather: WeatherSpan | null
  /**
   * Whether the window's activity fits the skin's burn time where the window's UV is
   * lowest (sun-safety.ts bestFitIn, ROADMAP item 56): lines.fit says what it needs when it
   * does not fit unprotected. Null without an activity window.
   */
  fit: BurnFit | null
  /**
   * The sentences, each without a final period. `weather` names the rain or heat that
   * moved or took away the activity window ("Rain likely 2pm–5pm"), and is null when the
   * weather changes nothing.
   */
  lines: {
    peak: string
    window: string
    /** What the window's activity needs when it does not fit unprotected (fit), else null. */
    fit: string | null
    weather: string | null
    burn: string | null
    tip: string
  }
  /** One paragraph for a share or a notification. */
  text: string
}

/** What briefing-activities.ts says of the day for the person's activities. */
export interface ActivityBriefing extends Pick<DailyBriefing, 'window' | 'fit' | 'weather'> {
  windowLine: string
  fitLine: string | null
  weatherLine: string | null
}

/** Plans the day's activities (briefActivities), or null when none runs that day. */
export type ActivityBriefer = (
  input: BriefingInput & Required<Pick<BriefingInput, 'formatTime'>>,
) => ActivityBriefing | null

/** "6am", "6:45am", "12pm": the default 12-hour clock. */
export function formatBriefingTime(hours: number): string {
  return formatClock12(hours)
}

/**
 * The low-UV spans around the day's protection window (protection.ts) of at least an
 * hour, from `from` on, in daylight (or the forecast's hours): before it and after it.
 */
function lowSpans(
  hourly: readonly BriefingHour[],
  protect: ProtectionWindow,
  from: number,
  daylight: Daylight | null,
): { from: number; to: number }[] {
  // Without the daylight, the forecast's hours bound the day, as for activity windows.
  const dayFrom = daylight?.from ?? Math.min(...hourly.map(h => h.hour))
  const dayTo = daylight?.to ?? Math.max(...hourly.map(h => h.hour))
  return [
    { from: Math.max(dayFrom, from), to: protect.from },
    { from: Math.max(protect.to, from), to: dayTo },
  ].filter(w => w.to - w.from >= 1)
}

function sentence(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/**
 * A day's briefing: the peak UV and its time (and what a clear sky would bring when
 * clouds lower it), the lowest-UV window for the person's activities (or the low-UV hours
 * when none runs that day), the burn time at the peak for their skin type and one line of
 * advice. `briefActivities` plans the activities; without it (null, while the web app is
 * still loading it) the briefing tells the low-UV hours, which hold for everyone.
 */
export function composeBriefing(
  input: BriefingInput,
  briefActivities: ActivityBriefer | null,
): DailyBriefing {
  const { day, dayLabel, nowHour, skinType, daylight = null } = input
  const formatTime = input.formatTime ?? formatBriefingTime
  const from = nowHour ?? -1
  const { hourly } = day
  const top = hourly.reduce<BriefingHour | null>(
    (best, h) => (!best || h.uv > best.uv ? h : best),
    null,
  )
  const peak =
    top && top.uv >= SUN_UP_UV
      ? { uv: top.uv, hour: peakHour(hourly, top.hour), passed: top.hour + 1 <= from }
      : null
  // A time range never breaks inside ("5pm to 8pm" stays on one line, REVIEW5 UI 3);
  // the shared text and the alert get plain spaces back below.
  const fromTo = (span: { from: number; to: number }) =>
    m.fromTo(formatTime(span.from), formatTime(span.to))

  // Clouds are among the least predictable parts of a forecast, so a coming peak they
  // lower also says what a clear sky would bring; a passed peak is history.
  const cloud = peak && !peak.passed ? cloudEffect(hourly) : null
  const peakAt =
    peak &&
    (peak.passed ? m.peaked : m.peaks)(formatUV(peak.uv), uvLabel(peak.uv), formatTime(peak.hour))
  const peakLine = peakAt
    ? cloud
      ? m.ifSkyClears(peakAt, formatUV(cloud.clearSky))
      : peakAt
    : m.nearZero

  // When protection is needed, shared with the pushes and alerts (protection.ts): judged
  // under a clear sky, so clouds that may break never relax the advice (REVIEW9 QA M2).
  const protect = protectionWindow(hourly, daylight)
  const ahead = <S extends { to: number }>(span: S | null) => (span && span.to > from ? span : null)
  const shade = ahead(shadeWindow(hourly, daylight))
  const protectAhead = ahead(protect)
  const activity = briefActivities?.({ ...input, formatTime }) ?? null
  let window: BriefingWindow | null
  let windowLine: string
  if (activity) {
    ;({ window, windowLine } = activity)
  } else {
    const spans = protectAhead ? lowSpans(hourly, protectAhead, from, daylight) : []
    window = spans.length ? { activity: null, spans } : null
    const rest = from >= 0 ? m.restOfDay : m.allDay
    windowLine = !protectAhead
      ? m.staysBand(belowProtect(), rest)
      : !protectAhead.forecastReaches
        ? m.staysBandUnlessClear(belowProtect(), rest)
        : spans.length
          ? m.isBandDuring(
              belowProtect(),
              spans
                .map((span, i) =>
                  i ? m.andTo(formatTime(span.from), formatTime(span.to)) : fromTo(span),
                )
                .join(m.spansJoin),
            )
          : m.staysBand(protectText(), rest)
  }

  // A passed peak's burn time is history; the dashboard's burn card has the current one.
  const burn = peak && !peak.passed ? burnMins(peak.uv, skinType) : null
  const burnLine = burn === null ? null : m.burn(burn)

  // From "now" on when today is under way: "until 5pm" once the span has begun.
  const during = (span: { from: number; to: number }) =>
    span.from <= from ? m.untilTime(formatTime(span.to)) : fromTo(span)
  // The band first, then the hours: "seek shade from 11am to 5pm, when UV is very high"
  // read as if 5pm itself were very high (REVIEW8 QA L4). When only a clear sky would
  // reach the band, the advice still stands and says why.
  // What to wear follows the level (sun-safety.ts sunSafetyLevel): a hat, sunglasses and
  // sunscreen from moderate, and shade too from very high, each for its own hours.
  const tip = shade
    ? shade.forecastReaches
      ? m.seekShade(shadeText(), during(shade), during(protectAhead ?? shade))
      : m.seekShadeIfClear(during(shade), shadeText(), during(protectAhead ?? shade))
    : protectAhead
      ? protectAhead.forecastReaches
        ? m.protect(protectText(), during(protectAhead))
        : m.protectIfClear(during(protectAhead), protectText())
      : protect
        ? m.lowRestOfDay
        : m.littleProtection

  const fitLine = activity?.fitLine ?? null
  const weatherLine = activity?.weatherLine ?? null
  const lines = {
    peak: sentence(peakLine),
    window: sentence(windowLine),
    fit: fitLine && sentence(fitLine),
    weather: weatherLine && sentence(weatherLine),
    burn: burnLine && sentence(burnLine),
    tip: sentence(tip),
  }
  const text = [
    m.paragraphStart(dayLabel, peakLine),
    windowLine,
    fitLine,
    weatherLine,
    burnLine,
    tip,
  ]
    .filter(Boolean)
    .map(part => sentence(part!))
    .join('. ')
    .replaceAll(NBSP, ' ')
  return {
    date: day.date,
    peak,
    window,
    burnMins: burn,
    cloud,
    weather: activity?.weather ?? null,
    fit: activity?.fit ?? null,
    lines,
    text: `${text}.`,
  }
}
