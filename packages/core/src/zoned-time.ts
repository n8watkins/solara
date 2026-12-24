// Wall-clock time in an IANA time zone, for code shared by the app and Functions
// (the .ics importer, imported events, alerts and heads-ups). It uses only Intl, so it
// runs the same in browsers and Node. The web app's own screens use lib/time.ts, which
// follows the same rules.
//
// The wall clock is read from `format()` of one fixed en-US numeric pattern, not from
// `formatToParts`: React Native's Hermes engine documents a smaller Intl (hermes
// doc/IntlAPIs.md) with DateTimeFormat's `format` and `resolvedOptions` but no
// `formatToParts`, and does not promise `hourCycle`. hermes-intl.test.ts runs core's time
// zone code on such an Intl and checks it against `formatToParts` where that exists.

/** A wall-clock date and time with no zone attached. */
export interface LocalDateTime {
  year: number
  /** 1-12. */
  month: number
  /** 1-31. */
  day: number
  /** 0-23. */
  hour: number
  minute: number
  second: number
}

/**
 * One formatter per zone, about 40 KB each, by its lower-case name: names come from
 * calendar files and ignore (ASCII) case. They are kept for good. There are only about 600
 * names, and dropping formatters to make new ones takes far more memory than keeping
 * them, because engines are slow to free them.
 */
const formatters = new Map<string, Intl.DateTimeFormat>()

/** How many formatters are kept now (tests). */
export const clockFormatterCount = (): number => formatters.size

/**
 * A fixed offset as a zone name (+05:30, -0800 or +01), in the forms engines that take
 * offsets read; \u2212 is the minus sign.
 */
const OFFSET_NAME = /^([+\u2212-])([01]\d|2[0-3])(?::?([0-5]\d))?$/

/** The offset in ms of a zone named by it, or null for any other name. */
function fixedOffsetMs(timeZone: string): number | null {
  const match = OFFSET_NAME.exec(timeZone)
  if (!match) return null
  const ms = (Number(match[2]) * 60 + Number(match[3] ?? 0)) * 60_000
  return match[1] === '+' ? ms : -ms
}

/** "06/15/2026, 17:05:09": en-US with Latin digits, the one pattern read here. */
function clockFormatter(timeZone: string): Intl.DateTimeFormat {
  // Only an ASCII name is put in lower case: that of the Kelvin sign is a plain "k", which
  // would make a zone of a name the engine refuses.
  const key = /^[ -~]*$/.test(timeZone) ? timeZone.toLowerCase() : timeZone
  let formatter = formatters.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US-u-nu-latn', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })
    formatters.set(key, formatter)
  }
  return formatter
}

/** True when `timeZone` is an IANA zone (or UTC) this runtime understands. */
export function isIanaTimeZone(timeZone: unknown): timeZone is string {
  if (typeof timeZone !== 'string' || !timeZone || timeZone.length > 64) return false
  try {
    // Whether the engine takes offsets is asked once per sign: there are thousands of them.
    clockFormatter(fixedOffsetMs(timeZone) === null ? timeZone : `${timeZone.charAt(0)}01:00`)
    return true
  } catch {
    return false
  }
}

const CLOCK_PATTERN = /(\d+)\/(\d+)\/(\d+)\D+(\d+):(\d+):(\d+)/

/** The wall clock in `timeZone` at `epochMs`. */
export function wallClockAt(epochMs: number, timeZone: string): LocalDateTime {
  const offset = fixedOffsetMs(timeZone)
  if (offset !== null) return utcAsLocal(epochMs + offset)
  const text = clockFormatter(timeZone).format(new Date(epochMs))
  const match = CLOCK_PATTERN.exec(text)
  if (!match) throw new RangeError(`Unreadable date in ${timeZone}: ${text}`)
  const [month, day, year, hour, minute, second] = match.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ]
  // Some engines write midnight as 24 with a 24-hour clock.
  return { year, month, day, hour: hour % 24, minute, second }
}

/** A wall-clock time read as if it were UTC (ms), for arithmetic on local times. */
export function localAsUtc(local: LocalDateTime): number {
  return Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second)
}

/** The wall-clock time `ms` stands for when read as UTC (the inverse of localAsUtc). */
export function utcAsLocal(ms: number): LocalDateTime {
  const date = new Date(ms)
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    hour: date.getUTCHours(),
    minute: date.getUTCMinutes(),
    second: date.getUTCSeconds(),
  }
}

/** The zone's UTC offset at `epochMs`, in ms (positive east of UTC). */
export function zoneOffsetMs(epochMs: number, timeZone: string): number {
  const whole = epochMs - (((epochMs % 1000) + 1000) % 1000)
  return localAsUtc(wallClockAt(whole, timeZone)) - whole
}

/**
 * The instant of a wall-clock time in `timeZone`. An ambiguous time (a fall-back
 * hour) maps to its first occurrence; a time inside a spring-forward gap maps to an
 * adjacent valid instant. Same rule as zonedInstant in lib/time.ts.
 */
export function instantInZone(local: LocalDateTime, timeZone: string): number {
  const wallMs = localAsUtc(local)
  const guess = wallMs - zoneOffsetMs(wallMs, timeZone)
  return wallMs - zoneOffsetMs(guess, timeZone)
}

const pad = (n: number) => String(n).padStart(2, '0')

/** 'YYYY-MM-DD' for a wall-clock time. */
export function isoDateOf(local: Pick<LocalDateTime, 'year' | 'month' | 'day'>): string {
  return `${String(local.year).padStart(4, '0')}-${pad(local.month)}-${pad(local.day)}`
}

/** The local date, 'YYYY-MM-DD', in `timeZone` at `epochMs`. */
export function zonedDate(epochMs: number, timeZone: string): string {
  return isoDateOf(wallClockAt(epochMs, timeZone))
}

/** Days in a month (month 1-12). */
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** Days since 1970-01-01 for a civil date. */
export function civilDay(year: number, month: number, day: number): number {
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000)
}

/** The weekday (0 = Sunday) of a civil date. */
export function weekdayOf(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}

/** 'YYYY-MM-DD' `days` after `dateStr` (negative goes back). */
export function shiftIsoDate(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const ms = Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1) + days * 86_400_000
  return isoDateOf(utcAsLocal(ms))
}

/** Minutes "now" is rounded up to, so a 10:32 visit offers a 10:35 start. */
const NOW_STEP_MINUTES = 5

/**
 * The current time as fractional hours, rounded up to a 5-minute step: the earliest
 * start a plan for today offers (next-slot.ts). Pass the forecast location's wall clock,
 * never the device's. Use the result as `nowHour` for today; future days use -1.
 */
export function nowHourOf(now: { hour: number; minute: number }): number {
  const minutes = now.hour * 60 + now.minute
  return (Math.ceil(minutes / NOW_STEP_MINUTES) * NOW_STEP_MINUTES) / 60
}
