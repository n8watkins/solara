// Pure view logic for the dashboard (components/Dashboard.tsx and the pieces in
// components/dashboard/): which days the account may see, the day picker's
// chips, and the UV card's big readout. Kept free of React so it is unit tested.
import type {
  DayWeather,
  HourlyForecast,
  SkinType,
  TierLevel,
  UserPreferences,
  WeatherResponse,
} from './types'
import type { BusyPeriod } from './gcal-view'
import type { BusyInterval } from '@solara/core/scheduler'
import type { UpcomingSlot } from '@solara/core/planner'
import { busyIntervalsForDay } from './gcal-view'
import { isStoreBuild } from './store-build'
import { getFutureDays } from '@solara/core/tiers'
import { burnMins, uvBand, vitDMins, type UVBand } from './weather'
import { dayPhrase } from '@solara/core/day-view'
import { peakHour } from '@solara/core/uv-peak'
import { RAIN_LIKELY_PERCENT } from '@solara/core/weather-fit'
import m from '@/messages/dashboard'

// Today's state at the place (todayOver, sunDown, when UV returns) is pure and shared
// with a native client, in @solara/core (packages/core/src/day-view.ts).
export {
  dayHourText,
  dayPhrase,
  nextHourWhere,
  sunDown,
  todayOver,
  type DayHour,
  type DayForecastView,
  type SunDown,
} from '@solara/core/day-view'

/** The planning upsell shown to plans with locked forecast days. */
export function upgradeCopy(): string {
  return m.goPro10Days
}

/** The locked forecast tab's upsell (its accessible name). */
export function lockedDaysUpsell(): string {
  return m.seeNext10Days
}

export interface DashboardAccess {
  /** Tier that decides how many forecast days show (a preview tier may override). */
  accessTier: TierLevel
  /** The account's own tier (guest, Free or Pro), which decides the activity limit. */
  activityTier: TierLevel
  accessibleDays: number
  visibleForecast: DayWeather[]
  /** The selected day when the tier may see it, else null (today). */
  selectedDay: DayWeather | null
  lockedForecastCount: number
  /** Upgrade copy for plans with locked days; null for Pro. */
  upgradeCopy: string | null
  showDayTabs: boolean
}

export function dashboardAccess(
  weather: WeatherResponse,
  prefs: UserPreferences,
  displayTier: TierLevel | undefined,
  selectedDay: DayWeather | null,
): DashboardAccess {
  const accessTier = displayTier || prefs.tier || 'anonymous'
  const activityTier = prefs.tier || 'anonymous'
  const accessibleDays = getFutureDays(accessTier)
  const visibleForecast = weather.forecast.slice(0, accessibleDays)
  // The day as forecast now, not as it was when it was picked.
  const allowed = visibleForecast.find(day => day.dateStr === selectedDay?.dateStr) ?? null
  // A store build offers no Pro days to buy (lib/store-build.ts): no locked tab or upsell.
  const lockedForecastCount = isStoreBuild()
    ? 0
    : Math.max(0, weather.forecast.length - visibleForecast.length)
  const upgrade = lockedForecastCount > 0 ? upgradeCopy() : null
  return {
    accessTier,
    activityTier,
    accessibleDays,
    visibleForecast,
    selectedDay: allowed,
    lockedForecastCount,
    upgradeCopy: upgrade,
    showDayTabs: visibleForecast.length > 1 || lockedForecastCount > 0,
  }
}

export interface DayChips {
  todayActive: boolean
  tomorrow: DayWeather | null
  tomorrowActive: boolean
  /** The "More days" chip, labeled with a later selected day; null when hidden. */
  more: { label: string; active: boolean } | null
  /** Forecast days the plan cannot see, behind the locked "10 days" tab (0: no tab). */
  lockedDays: number
}

/**
 * Today and Tomorrow are direct chips; every later visible day sits behind a "More
 * days" chip that names the selected day, and a plan with locked days gets a locked
 * tab that opens the Pro plans.
 */
export function dayChips(
  access: Pick<DashboardAccess, 'visibleForecast' | 'selectedDay' | 'lockedForecastCount'>,
): DayChips {
  const { visibleForecast, selectedDay, lockedForecastCount } = access
  const tomorrow = visibleForecast[1] ?? null
  const tomorrowActive = !!(selectedDay && tomorrow && selectedDay.dateStr === tomorrow.dateStr)
  const beyond = selectedDay && !tomorrowActive ? selectedDay : null
  return {
    todayActive: !selectedDay,
    tomorrow,
    tomorrowActive,
    more:
      visibleForecast.length > 2
        ? { label: beyond ? beyond.label : m.moreDays, active: !!beyond }
        : null,
    lockedDays: lockedForecastCount,
  }
}

export interface UVReadout {
  /** The UV now (null when unknown), or the day's peak on another day. */
  currentUV: number | null
  /** The live reading, which the strip calls "Now"; undefined when there is none. */
  liveUV: number | undefined
  peakUV: number
  /** The whole hour nearest the peak (peakHour in packages/core/src/uv-peak.ts). */
  peakHour: number
  /** The big number: the focused hour's UV, else currentUV. */
  headUV: number | null
  headTemp: number | undefined
  headCond: string
  /** " at 2pm" for a focused hour or a forecast "now", else " now" (today) or " peak". */
  headSuffix: string
  headBurn: number | null
  /**
   * The readout hour's chance of rain (percent) when rain is likely (weather-fit.ts
   * RAIN_LIKELY_PERCENT), else null. "Now" reads the current hour's forecast.
   */
  headRain: number | null
  /** Burn and vitamin D minutes at currentUV, for the metric cards. */
  burn: number | null
  vitD: number | null
}

/**
 * The UV card's readout. With no focused hour it shows the live reading (today)
 * or the day's peak, matching the header and the burn card; a scrubbed hour
 * shows that hour's forecast.
 *
 * Today's current hour is "now": its chip on the strip shows the live reading (the
 * provider's value at the clock's instant, which drifts from the hour's forecast as the
 * hour goes on), so focusing it keeps the live reading here too. Before, at 5:20pm the
 * readout said "0.1 Low now" beside a ringed 5pm chip reading 0.3 (REVIEW7 L7.3).
 * An older forecast has no live reading: "now" is then the hour's forecast, named by its
 * hour.
 */
export function uvReadout(
  weather: Pick<WeatherResponse, 'current' | 'now'>,
  hourly: HourlyForecast[],
  isToday: boolean,
  focused: HourlyForecast | null,
  skinType: SkinType,
  formatHour: (hour: number) => string,
): UVReadout {
  const peakEntry = hourly.reduce<HourlyForecast | undefined>(
    (best, h) => (h.uv > (best?.uv ?? 0) ? h : best),
    hourly[0],
  )
  const unfocused = isToday ? weather.current : peakEntry
  const currentUV = unfocused?.uv ?? (isToday ? null : 0)
  const peakUV = hourly.length ? Math.max(...hourly.map(h => h.uv)) : 0
  const topHour = hourly.find(h => h.uv === peakUV)?.hour
  const shown = focused && !(isToday && focused.hour === weather.now.hour) ? focused : null
  const headUV = shown ? shown.uv : currentUV
  const rainHour = shown ?? (isToday ? hourly.find(h => h.hour === weather.now.hour) : peakEntry)
  const rain = rainHour?.rainChance ?? 0
  return {
    currentUV,
    liveUV: isToday && !weather.current?.forecast ? weather.current?.uv : undefined,
    peakUV,
    peakHour: topHour === undefined ? 12 : peakHour(hourly, topHour),
    headUV,
    headTemp: (shown ?? unfocused)?.tempC,
    headCond: (shown ?? unfocused)?.condition ?? '',
    headSuffix: shown
      ? m.headAt(formatHour(shown.hour))
      : !isToday
        ? m.headPeak
        : weather.current?.forecast
          ? m.headAt(formatHour(weather.now.hour))
          : m.headNow,
    headBurn: burnMins(headUV ?? 0, skinType),
    headRain: rain >= RAIN_LIKELY_PERCENT ? rain : null,
    burn: burnMins(currentUV ?? 0, skinType),
    vitD: vitDMins(currentUV ?? 0, skinType),
  }
}

/** Theme tone for the big UV number; the label beside it names the band. */
export type UVNumberTone = 'none' | 'success' | 'warning' | 'accent' | 'danger'

const NUMBER_TONES: Record<UVBand, UVNumberTone> = {
  none: 'none',
  low: 'success',
  moderate: 'warning',
  high: 'accent',
  'very-high': 'danger',
  extreme: 'danger',
}

export function uvNumberTone(uv: number): UVNumberTone {
  return NUMBER_TONES[uvBand(uv)]
}

/** Calendar busy blocks per visible day, in the forecast's zone. */
export function busyByDate(
  periods: BusyPeriod[] | null,
  days: DayWeather[],
  timeZone: string,
): Record<string, BusyInterval[]> {
  const byDate: Record<string, BusyInterval[]> = {}
  if (periods)
    for (const day of days)
      byDate[day.dateStr] = busyIntervalsForDay(periods, day.dateStr, timeZone)
  return byDate
}

/** The free/busy query range: from now through the account's visible days. */
export function freeBusyRange(
  nowMs: number,
  accessibleDays: number,
): { timeMin: Date; timeMax: Date } {
  return {
    timeMin: new Date(nowMs),
    timeMax: new Date(nowMs + Math.max(1, accessibleDays) * 86_400_000),
  }
}

/**
 * What an activity card says once today's matching windows have passed. The
 * card's "Done for today" badge already says the day is over, so this only names
 * what comes next: the next slot, or, on the guest plan (today only), that signing
 * in shows tomorrow. It never points at a section the plan does not show.
 */
export function windowsPassedNote(
  next: Pick<UpcomingSlot, 'label' | 'slot'> | null,
  laterDaysVisible: boolean,
  formatTime: (hour: number) => string,
): string {
  if (!laterDaysVisible) return m.windowsPassedSignIn
  if (!next) return m.windowsPassedNone
  return m.windowsPassedNext(dayPhrase(false, next.label), formatTime(next.slot.start))
}
