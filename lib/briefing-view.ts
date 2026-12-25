// What the dashboard's briefing card shows (components/dashboard/DailyBriefing.tsx):
// which day it briefs, whether the plan may see that day, and the share text. The
// words come from the shared briefing in @solara/core.
import {
  briefingDay,
  composeBriefing,
  type ActivityBriefer,
  type DailyBriefing,
} from '@solara/core/briefing'
import type { Activity, DayWeather, SkinType, WeatherResponse } from './types'
import { addDays } from './time'
import m from '@/messages/dashboard'
import core from '@solara/core/messages/core'

export interface DailyBriefingView {
  /** "Today at a glance", "Tomorrow at a glance", "Wed, Jun 17 at a glance". */
  heading: string
  briefing: DailyBriefing
  /** The briefed day is beyond the plan (a guest after dark): offer sign-in instead. */
  locked: boolean
  shareTitle: string
  shareText: string
}

export interface BriefingViewInput {
  weather: Pick<WeatherResponse, 'now' | 'today' | 'tomorrow' | 'forecast'>
  /** A later day picked in the day picker, else null (today). */
  selectedDay: Pick<DayWeather, 'dateStr' | 'label' | 'hourly' | 'daylight'> | null
  /** Fractional "now" in the forecast's zone (packages/core/src/next-slot.ts nowHourOf). */
  nowHour: number
  /** Today is over at the place (packages/core/src/day-view.ts todayOver): brief tomorrow. */
  todayOver: boolean
  activities: readonly Activity[]
  skinType: SkinType
  /** The plan shows days after today (false on the guest plan). */
  laterDaysVisible: boolean
  city: string
  formatTime: (hours: number) => string
  /** A Celsius temperature in the display unit, for heat ("feels like 97°F"). */
  formatTemp?: (celsius: number) => string
  /**
   * Plans the activities (@solara/core/briefing-activities), once the activity plan it
   * loads with has arrived (useActivityPlanning in components/deferred.tsx); until then
   * null, and the briefing tells the day's low-UV hours. A plan without activities never
   * needs it, so a new guest's first load does not carry it.
   */
  briefActivities: ActivityBriefer | null
}

/**
 * The selected day's briefing, or with today selected: today's, or tomorrow's once
 * today is over (after sunset). Windows stay inside the briefed day's daylight.
 */
export function briefingView({
  weather,
  selectedDay,
  nowHour,
  todayOver,
  activities,
  skinType,
  laterDaysVisible,
  city,
  formatTime,
  formatTemp,
  briefActivities,
}: BriefingViewInput): DailyBriefingView {
  const picked = selectedDay
    ? {
        day: { date: selectedDay.dateStr, hourly: selectedDay.hourly },
        which: 'later' as const,
      }
    : briefingDay(
        { date: weather.now.date, hourly: weather.today },
        { date: addDays(weather.now.date, 1), hourly: weather.tomorrow },
        nowHour,
        todayOver,
      )
  const dayWord =
    picked.which === 'today'
      ? core.today
      : picked.which === 'tomorrow'
        ? core.tomorrow
        : selectedDay!.label
  const daylight = selectedDay
    ? selectedDay.daylight
    : weather.forecast.find(day => day.dateStr === picked.day.date)?.daylight
  const input = {
    day: picked.day,
    nowHour: picked.which === 'today' ? nowHour : null,
    activities,
    skinType,
    formatTime,
    ...(formatTemp && { formatTemp }),
    daylight: daylight ?? null,
  }

  return {
    heading: m.atAGlance(dayWord),
    briefing: composeBriefing({ ...input, dayLabel: dayWord }, briefActivities),
    locked: picked.which === 'tomorrow' && !laterDaysVisible,
    shareTitle: m.atAGlanceShareTitle(dayWord),
    shareText: composeBriefing(
      { ...input, dayLabel: city ? m.dayIn(dayWord, city) : dayWord },
      briefActivities,
    ).text,
  }
}
