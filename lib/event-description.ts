// A calendar event's description for a scheduled activity: why this slot, how flexible
// it is and the caveat. Its own module, loaded when an event is made (Google Calendar,
// a calendar file), so the first load carries none of it.
import type { PlannedSlot } from '@solara/core/next-slot'
import type { SlotRecommendation } from '@solara/core/scheduler'
import type { TimeFit } from '@solara/core/sun-safety'
import { tooLongText } from '@solara/core/sunscreen'
import m from '@/messages/calendar'
import type { Activity } from './types'
import { fmtClock, formatUV } from './weather'

/**
 * PURE. What an event says when the activity is too long for the skin type at its time `at`,
 * even with sunscreen (ROADMAP item 56), in the activity card's words; null when it is not.
 */
export function tooLongNote(fit: TimeFit, at: { from: number; to: number }): string | null {
  return tooLongText(fit, at, fmtClock)
}

/** PURE. The slot picked and why: "Recommended for 4pm: earliest free spot in ..." */
export function recommendedNote(
  rec: SlotRecommendation,
  formatTime: (hour: number) => string = fmtClock,
): string {
  const { reason } = rec
  return m.eventRecommended(
    formatTime(rec.start),
    `${reason.charAt(0).toLowerCase()}${reason.slice(1)}`,
  )
}

/** PURE. The human-readable event body explaining the pick and its flexibility. */
export function buildEventDescription(
  rec: PlannedSlot,
  activity: Activity,
  opts: { peakUV?: number; peakHour?: number } = {},
): string {
  const lines: string[] = [recommendedNote(rec)]
  const tooLong = tooLongNote(rec, { from: rec.start, to: rec.end })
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
