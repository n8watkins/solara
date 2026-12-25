// A calendar event's description for a scheduled activity: why this slot, the protection
// it needs, which starts that holds for and the caveat. Its own module, loaded when an
// event is made (Google Calendar, a calendar file), so the first load carries none of it.
import { slotFit, startsLikeSlot } from '@solara/core/next-slot'
import type { SlotRecommendation } from '@solara/core/scheduler'
import { burnFitText, fitStartText } from '@solara/core/sunscreen'
import m from '@/messages/calendar'
import type { Activity, HourlyForecast, SkinType } from './types'
import { fmtClock, formatUV } from './weather'

/** The day an event is on, and whose skin it is planned for. */
export interface EventDay {
  hourly: HourlyForecast[]
  /** The plan's: in a group, the most sensitive person's. */
  skinType: SkinType
}

/** PURE. The human-readable event body explaining the pick, its protection and flexibility. */
export function buildEventDescription(
  rec: SlotRecommendation,
  activity: Activity,
  opts: EventDay & { peakUV?: number; peakHour?: number },
): string {
  const lines: string[] = [
    m.eventRecommended(
      fmtClock(rec.start),
      `${rec.reason.charAt(0).toLowerCase()}${rec.reason.slice(1)}`,
    ),
  ]
  if (typeof opts.peakUV === 'number' && typeof opts.peakHour === 'number') {
    lines.push(m.eventPeak(formatUV(opts.peakUV), fmtClock(opts.peakHour)))
  }
  // The same sentence as the activity's card, since the event is read without it, and the
  // starts it is for, since the event can be moved.
  lines.push(burnFitText(slotFit(opts.hourly, activity, rec, opts.skinType)))
  const starts = startsLikeSlot(opts.hourly, activity, rec, opts.skinType)
  lines.push(
    starts.latestStart > starts.earliestStart
      ? fitStartText(fmtClock(starts.earliestStart), fmtClock(starts.latestStart))
      : fitStartText(fmtClock(rec.start)),
  )
  lines.push(m.eventCaveat)
  lines.push(m.eventPlannedBy)
  return lines.join('\n')
}
