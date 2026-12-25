// Setup flow data and the live UV preview (components/Onboarding.tsx).
import { formatDuration } from '@solara/core/duration'
import {
  FITZPATRICK_TYPES,
  type ForecastProvider,
  OPEN_METEO_FORECAST_URL,
  SKIN_BURN_BASE,
  SKIN_TYPES,
  appForecastRequest,
  burnMins,
  fetchJson,
  formatUV,
  uvLabel,
  fetchServedForecast,
  roundCoordinate,
} from '@solara/core'
import { SKIN_TYPE_LABELS } from './profiles'
import type { Location, SkinType } from './types'
import m from '@/messages/setup'

export type OnboardingStep = 'location' | 'uvpreview' | 'skin' | 'finish'

/** The 1-3 progress bar position of each step (the UV preview belongs to step 1). */
export const ONBOARDING_PROGRESS: Readonly<Record<OnboardingStep, 1 | 2 | 3>> = {
  location: 1,
  uvpreview: 1,
  skin: 2,
  finish: 3,
}

/** The step "Back" returns to, or null on the first step. */
export const ONBOARDING_BACK: Readonly<Record<OnboardingStep, OnboardingStep | null>> = {
  location: null,
  uvpreview: 'location',
  skin: 'location',
  finish: 'skin',
}

const SKIN_DESCRIPTIONS: Readonly<Record<SkinType, () => string>> = {
  'very-fair': () => m.skinDescVeryFair,
  fair: () => m.skinDescFair,
  medium: () => m.skinDescMedium,
  olive: () => m.skinDescOlive,
  dark: () => m.skinDescDark,
}

/**
 * A representative tone for each skin type, shown as a swatch beside its name so
 * the choice is quicker to make (Fitzpatrick types I to V-VI, see FITZPATRICK_TYPES).
 */
export const SKIN_SWATCHES: Readonly<Record<SkinType, string>> = {
  'very-fair': '#f7e2d4',
  fair: '#eac3a3',
  medium: '#cf9c6e',
  olive: '#a7774c',
  dark: '#6a442b',
}

export interface SkinOption {
  value: SkinType
  label: string
  desc: string
  /** The Fitzpatrick type, as "Type II". */
  fitzpatrick: string
  /** Rough minutes to a burn at UV 10, from the recommendation engine's table. */
  burnTime: string
}

/** The skin type choices, lightest first (setup and Settings). */
// Read when shown, in the page's language.
export const SKIN_OPTIONS: readonly SkinOption[] = SKIN_TYPES.map(value => ({
  value,
  get label() {
    return SKIN_TYPE_LABELS[value]
  },
  get desc() {
    return SKIN_DESCRIPTIONS[value]()
  },
  get fitzpatrick() {
    return m.typeLabel(FITZPATRICK_TYPES[value])
  },
  get burnTime() {
    return `~${formatDuration(SKIN_BURN_BASE[value])}`
  },
}))

/** The UV setup's burn times use when the live reading is too low to say much (Very high). */
export const SETUP_REFERENCE_UV = 10

/**
 * The UV setup's skin step quotes burn times at: the reading setup has just shown, when
 * it is moderate or higher, so the two screens agree with each other and with the
 * dashboard (REVIEW8 QA L3); otherwise, or without a reading, the reference UV 10.
 */
export function setupBurnUV(uvNow: number | null): { uv: number; live: boolean } {
  return uvNow !== null && uvNow >= 3
    ? { uv: uvNow, live: true }
    : { uv: SETUP_REFERENCE_UV, live: false }
}

/** The skin step's line saying which UV its burn times are for. */
export function setupBurnNote({ uv, live }: { uv: number; live: boolean }): string {
  return live
    ? m.burnNoteLive(formatUV(uv))
    : m.burnNoteReference(formatUV(uv), uvLabel(uv).toLowerCase())
}

/** Rough minutes to a burn for `skin` at `uv`, without sunscreen. */
export function setupBurnMinutes(skin: SkinType, uv: number): number {
  return burnMins(Math.max(uv, 0.5), skin) ?? 0
}

/**
 * The forecast proxy, when this build uses it (NEXT_PUBLIC_FORECAST_PROXY, fixed at build
 * time): the same provider as the dashboard (lib/forecast.ts), loaded on demand so a
 * build without the proxy carries none of it.
 */
const proxyProvider: (() => Promise<ForecastProvider>) | null =
  process.env.NEXT_PUBLIC_FORECAST_PROXY === '1' && process.env.NEXT_PUBLIC_FUNCTIONS_URL
    ? async () => (await import('./forecast')).forecastProvider()
    : null

/** The requests still under way, by place. */
const underWay = new Map<string, Promise<number>>()

/**
 * The UV index right now at `location`, rounded to one decimal. Rejects when
 * the provider fails or answers without a usable value. Asking again for a place still
 * being asked for (pressing "Go" twice) shares its request, so no wait starts over.
 *
 * With the forecast proxy on, it asks the proxy for the app's forecast (the commercial
 * API, decision D5; the proxy serves only that request), which also warms the cache
 * the dashboard reads next. Otherwise Open-Meteo's free API, for the current UV only.
 */
export function fetchCurrentUV(
  location: Pick<Location, 'lat' | 'lon'>,
  fetchImpl?: typeof fetch,
  provider: (() => Promise<ForecastProvider>) | null = proxyProvider,
): Promise<number> {
  const key = `${location.lat},${location.lon}`
  const asked = underWay.get(key)
  if (asked) return asked
  const asking = requestCurrentUV(location, fetchImpl, provider).finally(() => underWay.delete(key))
  underWay.set(key, asking)
  return asking
}

async function requestCurrentUV(
  location: Pick<Location, 'lat' | 'lon'>,
  fetchImpl: typeof fetch | undefined,
  provider: (() => Promise<ForecastProvider>) | null,
): Promise<number> {
  const data = provider
    ? await fetchServedForecast(
        await provider(),
        appForecastRequest(roundCoordinate(location.lat), roundCoordinate(location.lon)),
        { fetchImpl },
      )
    : ((await fetchJson(
        `${OPEN_METEO_FORECAST_URL}?latitude=${location.lat}&longitude=${location.lon}&current=uv_index&timezone=auto`,
        { fetchImpl },
      )) as { current?: { uv_index?: unknown } })
  const uv = data?.current?.uv_index
  if (typeof uv !== 'number' || !Number.isFinite(uv) || uv < 0) {
    throw new Error('Open-Meteo returned no current UV index')
  }
  return Math.round(uv * 10) / 10
}
