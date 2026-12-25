import { planningFor } from '@solara/core'
import type { UserPreferences, WeatherResponse } from '@/lib/types'
import type { ScheduledActivity } from '@/lib/scheduled'
import { scheduledSpan } from '@/lib/scheduled-view'
import { planActivityDay } from '@solara/core/next-slot'
import type { BusyInterval } from '@solara/core/scheduler'
import { activityColor } from '@/lib/activity-colors'
import { ScheduledSheet } from '../deferred'

/** The open scheduled event's sheet, with that day's plan for changing its time. */
export default function ScheduledDetails({
  item,
  prefs,
  weather,
  busyByDate,
  nowHour,
  onClose,
  onDone,
}: {
  item: ScheduledActivity
  prefs: UserPreferences
  weather: WeatherResponse
  /** A connected calendar's busy times: the suggested move avoids them, as on the card. */
  busyByDate: Record<string, BusyInterval[]>
  /** Fractional "now" on the forecast's today. */
  nowHour: number
  onClose: () => void
  onDone: (message: string) => void
}) {
  const activity = prefs.activities.find(a => a.id === item.activityId)
  const date = scheduledSpan(item, weather.timezone).date
  const day = weather.forecast.find(d => d.dateStr === date)
  const dayNowHour = date === weather.now.date ? nowHour : -1
  return (
    <ScheduledSheet
      item={item}
      activity={activity}
      color={activityColor(prefs.activities, item.activityId)}
      timeZone={weather.timezone}
      dayLabel={day?.label ?? date}
      plan={
        activity && day
          ? planActivityDay(day.hourly, activity, planningFor(prefs).skinType, {
              nowHour: dayNowHour,
              busy: busyByDate[date],
              daylight: day.daylight,
            })
          : null
      }
      nowHour={dayNowHour}
      onClose={onClose}
      onDone={onDone}
    />
  )
}
