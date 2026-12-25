'use client'
import { CalendarPlus, Download, Lock } from 'lucide-react'
import type { DayWeather, Activity, SkinType } from '@/lib/types'
import type { UpcomingSlot } from '@solara/core/planner'
import { planUpcomingSlots } from '@solara/core/planner'
import type { PlannedSlot } from '@solara/core/next-slot'
import type { BusyInterval } from '@solara/core/scheduler'
import { formatUV, uvBand, uvLabel } from '@/lib/weather'
import type * as IcsCode from '@/lib/ics'
import { useUnits } from '@/lib/use-units'
import { timeRange } from '@/lib/time'
import { TooLongLine } from './dashboard/BurnFitLine'
import { UV_BG } from './dashboard/uv-classes'
import { windowLabelText } from '@solara/core/recommendation'
import m from '@/messages/activities'
import { withMessages } from '@/lib/i18n'

interface Props {
  forecast: DayWeather[]
  activities: Activity[]
  skinType: SkinType
  dayLimit: number
  busyByDate?: Record<string, BusyInterval[]>
  nowHourToday?: number
  lockedDays: number
  upgradeCopy: string | null
  onUpgrade?: () => void
  /** When provided (calendar connected), books the slot on its specific day. */
  onBook?: (activity: Activity, rec: PlannedSlot, dateStr: string) => void
  /** Offers the .ics download (calendar export, on Free and Pro). */
  canExport?: boolean
}

/**
 * "Best day AND time this week": for each activity, the best upcoming day and a
 * concrete recommended slot across the forecast horizon, scheduled around the
 * calendar when connected. Hidden when there are no activities or only today is
 * visible (it would just echo the activity cards).
 */
export default function PlanAhead({
  forecast,
  activities,
  skinType,
  dayLimit,
  busyByDate = {},
  nowHourToday = -1,
  lockedDays,
  upgradeCopy,
  onUpgrade,
  onBook,
  canExport = true,
}: Props) {
  const fmt = useUnits()
  if (!activities.length || dayLimit <= 1) return null

  const plan = planUpcomingSlots(forecast, activities, skinType, dayLimit, busyByDate, nowHourToday)
  if (!plan.length) return null

  async function exportIcs() {
    // The calendar file code loads on the first export (and in the background soon
    // after the page loads, components/deferred.tsx).
    let ics: typeof IcsCode
    try {
      ics = await withMessages(['calendar', 'sunscreen'], () => import('@/lib/ics'))
    } catch (error) {
      console.error('Could not load the calendar export:', error)
      return
    }
    const { buildICS, recToIcsEvent, downloadICS } = ics
    const events = plan.map(({ activity, dateStr, slot }) => recToIcsEvent(activity, dateStr, slot))
    downloadICS('solara-sun-plan.ics', buildICS(events))
  }

  return (
    <div className="card" data-testid="plan-ahead">
      <div className="mb-3 flex items-start justify-between gap-3 tight:flex-wrap">
        <div>
          <p className="text-15 font-bold text-ink">{m.bestDayThisWeek}</p>
          <p className="mt-[3px] text-13 text-ink-3">{m.bestDayLead}</p>
        </div>
        {canExport && (
          <button
            className="btn shrink-0 text-12 whitespace-nowrap"
            onClick={() => void exportIcs()}
            title={m.exportTitle}
          >
            <Download size={14} /> {m.exportIcs}
          </button>
        )}
      </div>

      <div className="flex flex-col gap-2">
        {plan.map(({ activity, label, dateStr, slot }: UpcomingSlot) => (
          <div
            key={activity.id}
            data-testid="plan-ahead-row"
            data-activity={activity.id}
            data-date={dateStr}
            data-start={slot.start}
            data-end={slot.end}
            className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[10px] border-[0.5px] border-line-strong bg-surface-metric px-3 py-2.5"
          >
            <span className="shrink-0 text-20">{activity.icon}</span>
            {/* Wide enough for the time, and in Spanish for "10:45 a.m. – 12:15 p.m.": on a
                narrow phone the Book button, then the UV, move to the next line. */}
            <div className="min-w-0 flex-1 basis-[5.5rem] tight:basis-[7rem] [&:lang(es)]:basis-[7.5rem]">
              <p className="truncate text-13 font-semibold text-ink">{activity.name}</p>
              {/* On a narrow phone the line breaks after the dot, never inside the times. */}
              <p className="mt-0.5 text-12 text-ink-3" data-testid="plan-ahead-when">
                <span className="whitespace-nowrap">{label} ·</span>{' '}
                <span className="whitespace-nowrap">
                  {timeRange(fmt.time(slot.start), fmt.time(slot.end))}
                </span>
              </p>
            </div>
            {/* Color means one thing here: the slot's average UV, on the same scale
                as the hourly strip. The time-of-day label stays neutral. */}
            <div className="shrink-0 text-right tight:text-left [&:lang(es)]:max-[21.5rem]:text-left">
              <p className="text-12 font-semibold text-ink-2">
                {windowLabelText(slot.windowLabel)}
              </p>
              <span
                title={m.averageUv(formatUV(slot.avgUV), uvLabel(slot.avgUV))}
                className={`mt-[3px] inline-block rounded-full px-[7px] py-0.5 text-11 font-[650] whitespace-nowrap text-uv-ink ${UV_BG[uvBand(slot.avgUV)]}`}
              >
                {m.avgUv(formatUV(slot.avgUV))}
              </span>
            </div>
            {/* Read before the Book button, shown on a line of its own below the row. */}
            <TooLongLine at={slot} className="order-last basis-full" />
            {onBook && (
              <button
                className="btn shrink-0 px-2.5 py-1.5 text-11"
                onClick={() => onBook(activity, slot, dateStr)}
              >
                <CalendarPlus size={14} /> {m.book}
              </button>
            )}
          </div>
        ))}
      </div>

      {upgradeCopy && lockedDays > 0 && (
        <button
          onClick={onUpgrade}
          className="btn mt-3 w-full justify-center border-brand/40 text-12 text-accent"
        >
          <Lock size={14} /> {m.seeMoreDays(upgradeCopy, lockedDays)}
        </button>
      )}
    </div>
  )
}
