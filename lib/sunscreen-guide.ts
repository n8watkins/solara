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
 * Which SPF to use and what else to wear on a day, judged by its peak UV as protection
 * advice is (protectionUV); none without hours. A forecast can lack an hour, or an hour's
 * clear-sky UV:
 * - The sentence names the clear sky when its number is the clear sky's, and says "even
 *   under a clear sky" of a low day only when that is known for every hour.
 * - With hours missing in the middle, a low peak may not be the day's own, so the lines
 *   give the rule for any day instead of calling this one low.
 */
export function guideToday(hours: readonly GuideHour[], skinType: SkinType): string[] {
  const values = hours.map(protectionUV).filter(Number.isFinite)
  if (!values.length) return []
  const uv = Math.max(...values)
  const low = sunSafetyLevel(uv) === 'low'
  const hasGap = hours.some((h, i) => i > 0 && h.hour > hours[i - 1]!.hour + 1)
  if (low && hasGap) return [spfRuleText(skinType), sunGearRule()]
  const known = (h: GuideHour) => typeof h.clearSkyUV === 'number'
  const clearSky = low ? hours.every(known) : hours.some(h => known(h) && protectionUV(h) === uv)
  const spf = spfAdviceText(spfAdvice(uv, skinType), uv, skinType, clearSky)
  // A shirt, a hat and sunglasses from UV 3, shade too from 8; nothing on a low day.
  const gear = sunGearText(uv)
  return gear === null ? [spf] : [spf, gear]
}
