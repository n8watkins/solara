// The direct answer at the top of the dashboard (components/preview/RightNow.tsx): can I
// go out now, for how long, and with what protection? Pure, so each state is unit tested.
//
// It makes no rule of its own (docs/SUNSCREEN.md): when protection is needed and when to
// keep to the shade are protection.ts's spans, judged on the clear sky, so the times are
// the ones the briefing gives; the SPF is spfAdvice's for the day; and the burn time is the
// actual UV's, as on the burn card.
import { formatDuration } from '@solara/core/duration'
import {
  PROTECT_FROM_UV,
  protectionUV,
  protectionWindow,
  SHADE_FROM_UV,
  shadeWindow,
  type UvSpan,
} from '@solara/core/protection'
import { burnMins, skinTypeSkin } from '@solara/core/skin'
import { spfAdvice, sunSafetyLevel } from '@solara/core/sun-safety'
import type { Daylight } from '@solara/core/sun-times'
import { dayHourText, type SunDown } from './dashboard-view'
import type { HourlyForecast, SkinType, WeatherResponse } from './types'
import m from '@/messages/right-now'

export interface RightNowInput {
  weather: Pick<WeatherResponse, 'current' | 'now'>
  /** The shown day's hours. */
  hourly: readonly HourlyForecast[]
  daylight?: Daylight | null
  /** Fractional "now" at the place; null on another day. */
  nowHour: number | null
  /** The shown day's name ("Tomorrow"), for another day. */
  dayLabel: string
  /** The shown day's peak, as the UV card reads it. */
  peak: { uv: number; hour: number }
  /** Today before sunrise or after sunset. */
  sunDown: SunDown | null
  skinType: SkinType
  /** In group mode, the person whose skin type is used. */
  person?: string
  formatHour: (hour: number) => string
  formatTime: (hours: number) => string
}

export interface RightNowView {
  state: 'low' | 'protect' | 'shade' | 'night' | 'unknown'
  /** The UV the answer is about, and which one it is ("UV now"); null when there is none. */
  uv: { value: number; label: string } | null
  headline: string
  /** What protection to use; null at night. */
  protection: string | null
  /** How long skin has before a burn; null when there is no UV to say it from. */
  time: string | null
}

const within = (span: UvSpan | null, hour: number) => !!span && hour >= span.from && hour < span.to

export function rightNowView(input: RightNowInput): RightNowView {
  const { weather, hourly, daylight, nowHour, sunDown, skinType, formatHour, formatTime } = input
  const who = input.person ?? m.whoSkin(skinTypeSkin(skinType))
  const protectSpan = protectionWindow(hourly, daylight)
  const shadeSpan = shadeWindow(hourly, daylight)
  /** The day's SPF, for its highest clear-sky UV (as the sunscreen guide advises it). */
  const spfFor = (uv: number) =>
    spfAdvice(Math.max(uv, PROTECT_FROM_UV, ...hourly.map(protectionUV)), skinType).spf ?? 30

  if (nowHour === null) {
    const { uv, hour } = input.peak
    const burn = burnMins(uv, skinType)
    return {
      state: shadeSpan ? 'shade' : protectSpan ? 'protect' : 'low',
      uv: { value: uv, label: m.peakUv },
      headline: shadeSpan
        ? m.dayShade(input.dayLabel, formatTime(shadeSpan.from), formatTime(shadeSpan.to))
        : protectSpan
          ? m.dayProtect(input.dayLabel)
          : m.dayLow(input.dayLabel),
      protection: protectSpan
        ? m.protectFromTo(spfFor(uv), formatTime(protectSpan.from), formatTime(protectSpan.to))
        : m.noSunscreenAllDay,
      time:
        burn === null ? m.tooLowToBurn : m.burnAtPeak(formatHour(hour), who, formatDuration(burn)),
    }
  }

  if (sunDown) {
    return {
      state: 'night',
      uv: null,
      headline: sunDown.phase === 'after-sunset' ? m.sunIsDown : m.sunNotUp,
      protection: null,
      time: sunDown.uvReturns
        ? m.tooLowUntil(dayHourText(sunDown.uvReturns, formatHour))
        : m.tooLowToBurn,
    }
  }

  const uv = weather.current?.uv
  if (uv === undefined) {
    return {
      state: 'unknown',
      uv: null,
      headline: m.noReading,
      protection: m.protectUnknown(spfAdvice(SHADE_FROM_UV, skinType).spf ?? 50),
      time: null,
    }
  }

  // Without a live reading the UV is an older forecast's for this hour: named by its hour.
  const oldHour = weather.current?.forecast ? formatHour(weather.now.hour) : null
  const level = sunSafetyLevel(uv)
  const state =
    level === 'shade' || within(shadeSpan, nowHour)
      ? 'shade'
      : level === 'protect' || within(protectSpan, nowHour)
        ? 'protect'
        : 'low'
  const until = (span: UvSpan | null) =>
    span && within(span, nowHour) ? formatTime(span.to) : null
  const burn = burnMins(uv, skinType)
  const hour = hourly.find(h => h.hour === weather.now.hour)
  const cloudy = !!hour && sunSafetyLevel(hour.uv) !== sunSafetyLevel(protectionUV(hour))
  return {
    state,
    uv: { value: uv, label: oldHour ? m.uvAt(oldHour) : m.uvNow },
    headline:
      state === 'shade'
        ? m.shadeUntil(until(shadeSpan))
        : state === 'protect'
          ? m.fineWithProtection
          : oldHour
            ? m.lowExpectedAt(oldHour)
            : m.fineToGo,
    protection:
      state !== 'low'
        ? (cloudy ? m.protectIfClear : m.protect)(spfFor(uv), until(protectSpan))
        : protectSpan && protectSpan.from > nowHour
          ? m.noSunscreenUntil(formatTime(protectSpan.from), PROTECT_FROM_UV)
          : m.noSunscreenRest,
    time:
      burn === null
        ? m.tooLowToBurn
        : (oldHour ? m.burnOldForecast : m.burn)(who, formatDuration(burn)),
  }
}
