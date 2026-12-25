// What an activity's card says about sunscreen, for the Google Calendar links: the event
// they make is read without the card (ROADMAP item 62).
import { slotFit } from '@solara/core/next-slot'
import { burnFitText, fitStartText } from '@solara/core/sunscreen'
import type { Activity, HourlyForecast, SkinType } from './types'
import { fmtClock } from './weather'

/** The card's sentence for the activity started at `start`, and that it is for that start. */
export function slotAdvice(
  hourly: HourlyForecast[],
  activity: Activity,
  start: number,
  /** The plan's: in a group, the most sensitive person's. */
  skinType: SkinType,
): string {
  const slot = { start, end: start + activity.durationMins / 60 }
  return `${burnFitText(slotFit(hourly, activity, slot, skinType))} ${fitStartText(fmtClock(start))}`
}
