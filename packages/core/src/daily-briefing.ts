// The whole briefing in one call, for code that always plans with the person's activities
// (the morning alert and the Functions). The web app composes the two halves itself, so
// that a guest without activities does not download the planning (lib/briefing-view.ts).
import { composeBriefing, type BriefingInput, type DailyBriefing } from './briefing'
import { briefActivities } from './briefing-activities'

/** A day's briefing, planned with the person's activities: see composeBriefing. */
export function dailyBriefing(input: BriefingInput): DailyBriefing {
  return composeBriefing(input, briefActivities)
}
