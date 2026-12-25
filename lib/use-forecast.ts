'use client'
import { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from 'react'
import { coversToday, getCachedForecast, locationKey, setCachedForecast } from './cache'
import { fetchForecast, forecastView, mergeForecast } from './forecast'
import { ForecastStore, type ForecastState } from './forecast-store'
import { useOnline } from './offline'
import { resolveTimeZone, zonedNow } from './time'
import type { Location, WeatherResponse } from './types'
import { refresh as refreshNow, useZonedNow } from './use-zoned-now'

// The forecast data layer. lib/forecast-store.ts owns fetching: one request per
// location at a time (the dashboard and calendar share it), the request is aborted
// when nobody needs it any more (for example after switching location), and a
// forecast older than FORECAST_STALE_MS is refreshed in the background while the
// cached one stays on screen. The persisted per-location cache (lib/cache.ts) seeds
// it, so a reload or a location switch paints the last known forecast at once.

/** A forecast younger than this is shown without refetching. */
export const FORECAST_STALE_MS = 30 * 60 * 1000

/** Past this age the screens say from when the forecast is, also while a newer one loads. */
export const OLD_FORECAST_MS = 24 * 60 * 60 * 1000

/** The app's forecast store, persisting every forecast it fetches. */
export function createForecastStore(): ForecastStore {
  return new ForecastStore({
    fetchForecast: async (location, signal) => {
      const answer = await fetchForecast(location, { signal })
      // The proxy's earlier copy (answer.stale) never replaces a newer forecast. One dated in
      // the future does not count as newer: the device's clock was put back since.
      const kept = getCachedForecast(location.lat, location.lon)
      if (kept && kept.fetchedAt > answer.fetchedAt && kept.fetchedAt <= Date.now()) return kept
      // Throws for an answer without usable hours: a failed refresh, never stored.
      const data = mergeForecast(answer, kept)
      setCachedForecast(location.lat, location.lon, data)
      return data
    },
    readCache: location => getCachedForecast(location.lat, location.lon),
    keyOf: location => locationKey(location.lat, location.lon),
    staleMs: FORECAST_STALE_MS,
  })
}

const ForecastStoreContext = createContext<ForecastStore | null>(null)

/** Provides the forecast store to the screens below (one per app). */
export const ForecastStoreProvider = ForecastStoreContext

/** The forecast store from ForecastStoreProvider. */
export function useForecastStore(): ForecastStore {
  const store = useContext(ForecastStoreContext)
  if (!store) throw new Error('useForecastStore needs a ForecastStoreProvider')
  return store
}

const NO_LOCATION: ForecastState = Object.freeze({
  data: undefined,
  updatedAt: 0,
  error: false,
  pending: true,
})
const noSubscription = () => () => {}

/** The forecast state for `location`, loading it while shown. Pass null to load nothing. */
export function useForecast(location: Location | null | undefined) {
  const store = useForecastStore()
  const key = location ? locationKey(location.lat, location.lon) : null
  // Resubscribes only when the place changes, not when the location object does.
  const subscribe = useCallback(
    (listener: () => void) => (location ? store.subscribe(location, listener) : noSubscription()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, key],
  )
  const state = useSyncExternalStore(
    subscribe,
    () => (location ? store.getState(location) : NO_LOCATION),
    () => NO_LOCATION,
  )
  const refetch = useCallback(() => {
    if (location) store.refetch(location)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, key])
  return { ...state, refetch }
}

export interface WeatherState {
  /** The forecast as seen now in the location's zone, or null without one for today. */
  weather: WeatherResponse | null
  /** True while there is no forecast to show and one is loading (offline, none is). */
  loading: boolean
  /**
   * The last fetch failed (the last forecast, if any, stays on screen). The browser is
   * online (offline, nothing is requested), so the screens name the forecast service, not
   * the person's connection, and the store tries again every minute while they show
   * (lib/forecast-store.ts errorRetryMs) (REVIEW8 QA L5).
   */
  error: boolean
  /** When the forecast on screen was fetched (ms since the epoch); 0 without one. */
  updatedAt: number
  /**
   * The forecast on screen is over a day old (OLD_FORECAST_MS), or the proxy's earlier
   * copy (ForecastData.stale), served while its upstream budget is spent; `updatedAt`
   * says from when.
   */
  stale: boolean
  /** Fetch a fresh forecast now. */
  refresh: () => void
}

/**
 * The forecast for `location` as the screens use it: "today" and "now" are read
 * in the forecast's own time zone from a minute clock, so the view rolls over at
 * the location's midnight, and that day's forecast is refetched when it does.
 * Pass null to load nothing.
 */
export function useWeather(location: Location | null | undefined): WeatherState {
  const store = useForecastStore()
  const forecast = useForecast(location)
  const data = forecast.data
  const now = useZonedNow(resolveTimeZone(data?.timezone, location?.timezone))
  const online = useOnline()
  // A forecast left on screen past its last day says nothing about today either.
  const weather = data && coversToday(data, now.epochMs) ? forecastView(data, now, location) : null
  const fetchedDate = data ? zonedNow(data.timezone, data.fetchedAt).date : null
  const refetch = forecast.refetch
  useEffect(() => {
    if (fetchedDate && fetchedDate < now.date) refetch()
  }, [fetchedDate, now.date, refetch])
  // The store reads the clock itself: after sleep, `now` can be hours behind it for a moment.
  useEffect(() => store.checkClock(), [store, now.epochMs])
  // Once the clock is put back, `now` is hours ahead until its next minute: a forecast that
  // gets a new date meanwhile would look hours old.
  useEffect(refreshNow, [forecast.updatedAt])
  return {
    weather,
    loading: !weather && !forecast.error && online && !!location,
    error: forecast.error,
    updatedAt: forecast.updatedAt,
    stale: !!data?.stale || now.epochMs - forecast.updatedAt > OLD_FORECAST_MS,
    refresh: refetch,
  }
}
