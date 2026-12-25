// Skin types and how fast each burns: what the first screen needs of the recommendation
// engine, kept apart from the search for an activity's windows (recommendation.ts, which
// re-exports it), so a guest without activities does not download that.
import m from './messages/core'

export type SkinType = 'very-fair' | 'fair' | 'medium' | 'olive' | 'dark'

/**
 * Minutes to a burn at UV 10 for each skin type (scaled by 10 / UV).
 *
 * One UV index unit is 25 mW/m2 of erythemally weighted UV, so at UV 10 a minute is
 * 15 J/m2 and each value here stands for a burn dose (minimal erythema dose) of 15 times
 * it: 150, 225, 375, 525 and 600 J/m2. Typical doses by Fitzpatrick phototype are
 * 150-300 (I), 250-350 (II), 300-500 (III), 450-600 (IV), 600-1,000 (V) and 1,000-1,200
 * (VI) J/m2 effective (Snatchfold, J Cosmet Dermatol 2019;18:1062, doi:10.1111/jocd.12547,
 * table 1, after Fitzpatrick 1988). Each type sits at or near the low end of its range,
 * the cautious side; "dark" (V-VI) uses type V's low end, 600 J/m2 (40 min), not the
 * 750 it once used, which was longer than typical for type V (REVIEW10 VERIFY10 N5).
 */
export const SKIN_BURN_BASE: Readonly<Record<SkinType, number>> = Object.freeze({
  'very-fair': 10,
  fair: 15,
  medium: 25,
  olive: 35,
  dark: 40,
})

/** Every skin type, lightest first. */
export const SKIN_TYPES: readonly SkinType[] = Object.freeze([
  'very-fair',
  'fair',
  'medium',
  'olive',
  'dark',
])

/** A Fitzpatrick skin phototype, as Solara groups them. */
export type FitzpatrickType = 'I' | 'II' | 'III' | 'IV' | 'V-VI'

/**
 * The Fitzpatrick phototype each skin type stands for (Fitzpatrick TB, "The validity
 * and practicality of sun-reactive skin types I through VI", Arch Dermatol 1988;
 * 124:869-871). Types V and VI share one skin type and its burn estimate, the more
 * cautious type V one; the standard questionnaire's scoring groups them the same way
 * (skin-quiz.ts).
 */
export const FITZPATRICK_TYPES: Readonly<Record<SkinType, FitzpatrickType>> = Object.freeze({
  'very-fair': 'I',
  fair: 'II',
  medium: 'III',
  olive: 'IV',
  dark: 'V-VI',
})

/**
 * The skin type that burns fastest among `skinTypes` (the shortest time to a burn in
 * SKIN_BURN_BASE), or null for none. Planning for a group uses it, so a plan that suits
 * the most sensitive person suits everyone in it.
 */
export function mostSensitiveSkinType(skinTypes: Iterable<SkinType>): SkinType | null {
  let most: SkinType | null = null
  for (const skin of skinTypes) {
    if (most === null || SKIN_BURN_BASE[skin] < SKIN_BURN_BASE[most]) most = skin
  }
  return most
}

export function isSkinType(value: unknown): value is SkinType {
  return typeof value === 'string' && (SKIN_TYPES as readonly string[]).includes(value)
}

/** Estimated minutes to a burn at `uv`, or null when UV is negligible. */
export function burnMins(uv: number, skinType: SkinType): number | null {
  if (uv < 0.5) return null
  const base = SKIN_BURN_BASE[skinType] as number | undefined
  if (base == null) throw new Error(`Unknown skin type: ${String(skinType)}`)
  return Math.round((base * 10) / uv)
}

const SKIN_NAMES: Readonly<Record<SkinType, () => string>> = Object.freeze({
  'very-fair': () => m.skinVeryFair,
  fair: () => m.skinFair,
  medium: () => m.skinMedium,
  olive: () => m.skinOlive,
  dark: () => m.skinDark,
})

/** A skin type's name in a sentence ("fair"), and with its noun ("fair skin"). */
export function skinTypeName(skin: SkinType): string {
  return SKIN_NAMES[skin]()
}
export function skinTypeSkin(skin: SkinType): string {
  return m.skinOf(SKIN_NAMES[skin]())
}
