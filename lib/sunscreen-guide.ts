// Today's lines in the sunscreen guide (components/dashboard/SunscreenGuide.tsx), pure.
import type { SkyHour } from '@solara/core/forecast-quality'
import { protectionUV } from '@solara/core/protection'
import type { SkinType } from '@solara/core/recommendation'
import { sunSafetyLevel } from '@solara/core/sun-safety'
import {
  spfAdvice,
  spfAdviceText,
  spfRuleText,
  sunGearRule,
  sunGearText,
} from '@solara/core/sunscreen'

/** One hour of the day the guide reads. */
export type GuideHour = SkyHour & { hour: number }

/**
 * The hours a day's highest UV can fall in: by the clock, the sun is highest between about
 * 11am (the east of India) and 3:40pm (the west of Alaska and Greenland in summer).
 */
const PEAK_HOURS = [10, 11, 12, 13, 14, 15, 16]

/**
 * Which SPF to use and what else to wear on a day, judged by its peak UV as protection
 * advice is (protectionUV); none without hours. A forecast can lack an hour, or an hour's
 * clear-sky UV:
 * - The sentence names the clear sky when its number is the clear sky's, and says "even
 *   under a clear sky" of a low day only when that is known for every hour.
 * - Without every one of PEAK_HOURS, a low peak may not be the day's own, so the lines give
 *   the rule for any day instead of calling this one low.
 */
export function guideToday(hours: readonly GuideHour[], skinType: SkinType): string[] {
  const values = hours.map(protectionUV).filter(Number.isFinite)
  if (!values.length) return []
  const uv = Math.max(...values)
  const low = sunSafetyLevel(uv) === 'low'
  const knowsPeak = PEAK_HOURS.every(hour => hours.some(h => h.hour === hour))
  if (low && !knowsPeak) return [spfRuleText(skinType), sunGearRule()]
  const known = (h: GuideHour) => typeof h.clearSkyUV === 'number'
  const clearSky = low ? hours.every(known) : hours.some(h => known(h) && protectionUV(h) === uv)
  const spf = spfAdviceText(spfAdvice(uv, skinType), uv, skinType, clearSky)
  // A shirt, a hat and sunglasses from UV 3, shade too from 8; nothing on a low day.
  const gear = sunGearText(uv)
  return gear === null ? [spf] : [spf, gear]
}
