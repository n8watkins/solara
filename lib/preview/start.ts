// Starts the design preview in this tab (lib/preview-switch.ts), before the app renders:
// storage of its own, a copy of the plan to show, and the preview's parts. Loaded on
// demand, so none of it is in the normal app's first load.
import { ANALYTICS_CONSENT_STORAGE_KEY } from '../analytics-consent'
import { ACCOUNT_OWNER_KEY } from '../app-routes'
import { CITY_PARAM, cityLocation, cityParam } from '../city-preset'
import { asGuestPrefs, GUEST_KEY, loadGuestPrefs, saveGuestPrefs } from '../guest'
import {
  deviceLanguages,
  LANGUAGE_STORAGE_KEY,
  loadInitialMessages,
  resolveLanguage,
  storedLanguage,
  withMessages,
} from '../i18n'
import { INSTALL_DISMISS_KEY } from '../install-prompt'
import { defaultPrefs, PREFS_KEY } from '../local-prefs'
import { preview } from '../preview-parts'
import { PREVIEW_PARAM, type Preview } from '../preview-switch'
import { syncTheme, THEME_STORAGE_KEY } from '../theme'
import type { Location, UserPreferences } from '../types'
import { installStorage, previewStorage } from './storage'

/** How the page looks and what was already answered: the same in the preview. */
const CARRIED = [THEME_STORAGE_KEY, ANALYTICS_CONSENT_STORAGE_KEY, INSTALL_DISMISS_KEY]

/** Copies `key` as it is, without reading it through the app, which may write it back. */
function copy(from: Storage, to: Storage, key: string) {
  const value = from.getItem(key)
  if (value !== null) to.setItem(key, value)
}

/** The city list's place for a slug, else one in the device's time zone, else New York. */
async function cityFor(slug: string | null): Promise<Location> {
  const { default: cities } = await import('../cities/cities.json')
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const near = cities.find(city => city.timezone === zone)
  const place =
    (slug && cityLocation(cities, slug)) || cityLocation(cities, near?.slug ?? 'new-york')
  if (!place) throw new Error('The preview has no city to show')
  return place
}

/** The plan copied from this browser: the signed-in account's as last seen, or a guest's. */
async function copiedPlan(): Promise<UserPreferences | null> {
  const account = window.localStorage.getItem(PREFS_KEY)
    ? (await import('../prefs')).loadLocalPrefs()
    : null
  window.localStorage.removeItem(PREFS_KEY)
  return account?.location ? asGuestPrefs(account) : loadGuestPrefs()
}

/**
 * Starts the preview. Opening one of its addresses starts it over; a later page load in
 * the same tab goes on where it was. Rejects when it cannot start; nothing kept in this
 * browser has changed then either.
 */
export async function startPreview(mode: Preview): Promise<void> {
  const real = window.localStorage
  const store = previewStorage(window.sessionStorage)
  const url = new URL(window.location.href)
  const opened = url.searchParams.has(PREVIEW_PARAM)
  if (opened) {
    store.clear()
    for (const key of CARRIED) copy(real, store, key)
    // Setup starts in the device's language, as on a first visit.
    if (mode === 'dashboard') {
      copy(real, store, LANGUAGE_STORAGE_KEY)
      copy(real, store, GUEST_KEY)
      // Without its owner marker the copy is no session: only the plan is used.
      if (real.getItem(ACCOUNT_OWNER_KEY)) copy(real, store, PREFS_KEY)
    }
  }
  // From here on the app reads and writes the preview's storage only.
  installStorage(store)

  if (opened) {
    if (mode === 'dashboard') {
      const slug = cityParam(url.search)
      const plan = await copiedPlan()
      const location = !slug && plan?.location ? plan.location : await cityFor(slug)
      // The app follows the plan's language, so a sample plan takes the page's.
      const start = plan ?? {
        ...defaultPrefs(location),
        language: storedLanguage() ?? undefined,
      }
      saveGuestPrefs({ ...start, location, onboardingComplete: true })
      url.searchParams.delete(CITY_PARAM)
    }
    // A reload goes on where the preview was instead of starting it over.
    url.searchParams.delete(PREVIEW_PARAM)
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
  }

  const robots = document.createElement('meta')
  robots.name = 'robots'
  robots.content = 'noindex, nofollow'
  document.head.append(robots)

  // The page's head scripts have read the real choices; from now on the preview's count.
  syncTheme()
  document.documentElement.lang = resolveLanguage(storedLanguage(), deviceLanguages())
  await loadInitialMessages()
  const { default: RightNow } = await withMessages(
    ['rightNow'],
    () => import('@/components/preview/RightNow'),
  )
  preview.parts = { RightNow, tomorrow: mode === 'dashboard' }
}
