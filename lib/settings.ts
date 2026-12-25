// Pure logic behind the Settings dialog (components/PreferencesModal.tsx): the
// draft it edits, whether that draft has unsaved changes, and the plan limits
// it lists on the Account tab.
import { QUIET_HOURS, UV_ALERT_THRESHOLD } from '@solara/core'
import { calendarFeatureLabel } from './plans'
import { TIER_LIMITS } from '@solara/core/tiers'
import type { Location, SkinType, TierLevel, UserPreferences } from './types'
import { deviceLanguageToSave } from './device-language'
import { deviceLanguages } from './i18n'
import m from '@/messages/pricing'

/** The preferences the Settings dialog edits, with every default filled in. */
export interface SettingsDraft {
  skinType: SkinType
  location: Location
  showSunPath: boolean
  hiddenActivitySuggestionIds: string[]
  collapsedActivityCategories: string[]
  notificationHour: number
  /** The UV alert's threshold; UV_ALERT_THRESHOLD.off (0) is off. */
  uvAlertThreshold: number
  /** When alerts other than the morning one wait. */
  quietHours: { from: number; to: number }
  /** Pro heads-ups before high-UV events (on unless turned off). */
  eventHeadsUp: boolean
  /** The daily UV push for Free accounts (on unless turned off). */
  dailyUv: boolean
  /** 'auto' follows the browser locale. */
  temperatureUnit: NonNullable<UserPreferences['temperatureUnit']>
  /** 'auto' follows the browser locale. */
  clockFormat: NonNullable<UserPreferences['clockFormat']>
  /** 'auto' follows the device's language. */
  language: NonNullable<UserPreferences['language']>
}

const DRAFT_FIELDS = [
  'skinType',
  'location',
  'showSunPath',
  'hiddenActivitySuggestionIds',
  'collapsedActivityCategories',
  'notificationHour',
  'uvAlertThreshold',
  'quietHours',
  'eventHeadsUp',
  'dailyUv',
  'temperatureUnit',
  'clockFormat',
  'language',
] as const satisfies readonly (keyof SettingsDraft)[]

/** Morning notifications go out at 7:00 local time unless the person picks another hour. */
export const DEFAULT_NOTIFICATION_HOUR = 7

/** The draft a freshly opened Settings dialog starts from. */
export function settingsDraftFrom(prefs: UserPreferences): SettingsDraft {
  return {
    skinType: prefs.skinType,
    location: prefs.location,
    showSunPath: prefs.showSunPath !== false,
    hiddenActivitySuggestionIds: prefs.hiddenActivitySuggestionIds ?? [],
    collapsedActivityCategories: prefs.collapsedActivityCategories ?? [],
    notificationHour: prefs.notificationHour ?? DEFAULT_NOTIFICATION_HOUR,
    uvAlertThreshold: prefs.uvAlertThreshold ?? UV_ALERT_THRESHOLD.off,
    quietHours: prefs.quietHours ?? { ...QUIET_HOURS.default },
    eventHeadsUp: prefs.eventHeadsUp !== false,
    dailyUv: prefs.dailyUv !== false,
    temperatureUnit: prefs.temperatureUnit ?? 'auto',
    clockFormat: prefs.clockFormat ?? 'auto',
    language: prefs.language ?? 'auto',
  }
}

/**
 * True when the draft differs from the saved preferences. A field set back to
 * its saved value (or to the default the saved value stands for) is not a change.
 */
export function isSettingsDraftDirty(prefs: UserPreferences, draft: SettingsDraft): boolean {
  return Object.keys(changedSettings(prefs, draft)).length > 0
}

function changedSettings(prefs: UserPreferences, draft: SettingsDraft): Partial<SettingsDraft> {
  const saved = settingsDraftFrom(prefs)
  return Object.fromEntries(
    DRAFT_FIELDS.filter(field => JSON.stringify(saved[field]) !== JSON.stringify(draft[field])).map(
      field => [field, draft[field]],
    ),
  )
}

/**
 * The preferences to save: only what the dialog changed since it opened on `opened`, so a
 * default it fills in, or a value another device changed meanwhile, is not written. Set to
 * Automatic, the plan also keeps the language this device resolves (lib/device-language.ts),
 * saved with the rest, so an account switched back to Automatic gets its pushes in it.
 */
export function applySettingsDraft(
  prefs: UserPreferences,
  draft: SettingsDraft,
  languages: readonly string[] = deviceLanguages(),
  opened: UserPreferences = prefs,
): UserPreferences {
  const updated = { ...prefs, ...changedSettings(opened, draft) }
  const deviceLanguage = deviceLanguageToSave(updated, languages)
  return deviceLanguage ? { ...updated, deviceLanguage } : updated
}

/** One row of the plan summary: a count or note, or whether the feature is included. */
export interface PlanLimitRow {
  label: string
  value: string | boolean
}

export function planLimitRows(tier: TierLevel, activityCount: number): PlanLimitRow[] {
  return [
    {
      label: m.activities,
      value: `${activityCount} / ${TIER_LIMITS[tier].activities}`,
    },
    { label: calendarFeatureLabel(), value: TIER_LIMITS[tier].calendar },
    { label: m.tenDayForecast, value: tier === 'paid' },
  ]
}
