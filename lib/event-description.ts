// A calendar event's description for a scheduled activity: why this slot, how flexible
// it is and the caveat. Its own module, loaded when an event is made (Google Calendar,
// a calendar file), so the first load carries none of it.
import type { PlannedSlot } from '@solara/core/next-slot'
import type { TimeFit } from '@solara/core/sun-safety'
import { tooLongText } from '@solara/core/sunscreen'
import m from '@/messages/calendar'
import type { Activity } from './types'
import { fmtClock, formatUV } from './weather'

/**
 * PURE. What an event says when the activity is too long for the skin type at its time, even
 * with sunscreen (ROADMAP item 56), in the activity card's words; null when it is not.
 */
export function tooLongNote(at: TimeFit): string | null {
  return tooLongText(at, fmtClock)
}

/** PURE. The human-readable event body explaining the pick and its flexibility. */
export function buildEventDescription(
  rec: PlannedSlot,
  activity: Activity,
  opts: { peakUV?: number; peakHour?: number } = {},
): string {
  const lines: string[] = [
    m.eventRecommended(
      fmtClock(rec.start),
      `${rec.reason.charAt(0).toLowerCase()}${rec.reason.slice(1)}`,
    ),
  ]
  const tooLong = tooLongNote(rec)
  if (tooLong) lines.push(tooLong)
  if (rec.latestStart > rec.earliestStart) {
    lines.push(m.eventFlexible(fmtClock(rec.earliestStart), fmtClock(rec.latestStart)))
  }
  if (typeof opts.peakUV === 'number' && typeof opts.peakHour === 'number') {
    lines.push(m.eventPeak(formatUV(opts.peakUV), fmtClock(opts.peakHour)))
  }
  lines.push(activity.sunscreen ? m.eventSpf : m.eventNoSunscreen)
  lines.push(m.eventCaveat)
  lines.push(m.eventPlannedBy)
  return lines.join('\n')
}
