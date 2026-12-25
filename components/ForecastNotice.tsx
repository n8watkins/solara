'use client'
import { History, WifiOff } from 'lucide-react'
import { forecastStamp, useOnline } from '@/lib/offline'
import type { WeatherResponse } from '@/lib/types'
import { useUnits } from '@/lib/use-units'
import AppNotice from './AppNotice'
import m from '@/messages/app'
import dashboard from '@/messages/dashboard'

/**
 * Says when the forecast on screen is not a current one, and how old it is, in the
 * place's own clock. At most one note shows:
 * - offline: the app opens from the app-shell service worker (scripts/sw/shell.ts) with
 *   the last forecast for the place from this browser's cache (lib/cache.ts), and
 *   refreshes by itself once the browser is back online, when this note goes away;
 * - error: the last refresh failed, and "Retry" asks again at once;
 * - stale: the forecast is over a day old while a newer one loads, or the forecast proxy
 *   answered with its last good copy from an earlier hour because its upstream budget was
 *   spent (ForecastData.stale); the next refresh replaces it.
 */
export default function ForecastNotice({
  weather,
  updatedAt,
  stale,
  error,
  onRetry,
  readOnly,
}: {
  /** The forecast on screen, or null when there is none for this place yet. */
  weather: WeatherResponse | null
  /** When that forecast was fetched (ms since the epoch). */
  updatedAt: number
  /** The forecast is an old one (lib/use-forecast.ts WeatherState.stale). */
  stale: boolean
  /** The last refresh failed. */
  error: boolean
  onRetry: () => void
  /** The account is shown from this browser's copy and cannot be changed yet. */
  readOnly?: boolean
}) {
  const online = useOnline()
  const fmt = useUnits()
  const stamp = weather && updatedAt ? forecastStamp(updatedAt, weather.now, fmt.time) : null
  if (online) {
    if (!stamp) return null
    if (error) {
      return (
        <AppNotice tone="error" icon="⚠️" action={{ label: m.retry, onClick: onRetry }}>
          {dashboard.forecastErrorRefresh(stamp)}
        </AppNotice>
      )
    }
    if (!stale) return null
    return (
      <AppNotice
        tone="notice"
        role="status"
        icon={<History aria-hidden="true" size={16} strokeWidth={2.25} />}
      >
        {m.forecastStale(stamp)}
      </AppNotice>
    )
  }
  return (
    <AppNotice
      tone="notice"
      role="status"
      icon={<WifiOff aria-hidden="true" size={16} strokeWidth={2.25} />}
    >
      {stamp ? m.offlineWithForecast(stamp) : m.offlineNoForecast}
      {readOnly && m.offlineReadOnly}
    </AppNotice>
  )
}
