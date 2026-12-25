// The device's position, for every "Use my location" (setup, the place menu and Settings)
// and the travel prompt's check, so they all wait as long for it and give the same reasons
// when there is none.
import type { Point } from '@solara/core/travel'
import m from '@/messages/setup'

/** How old a cached device position may be (default, owner may change). */
export const POSITION_MAX_AGE_MS = 10 * 60 * 1000
/** How long the position may take before the lookup gives up. */
export const POSITION_TIMEOUT_MS = 15 * 1000

/** No position: `code` is the browser's GeolocationPositionError code, or null without geolocation. */
export class NoPositionError extends Error {
  constructor(readonly code: number | null) {
    super('No device position')
    this.name = 'NoPositionError'
  }
}

/** The device's position, once. The browser asks for permission when it has none yet. */
export function devicePosition(): Promise<Point> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new NoPositionError(null))
      return
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
      error => reject(new NoPositionError(error.code)),
      {
        enableHighAccuracy: false,
        maximumAge: POSITION_MAX_AGE_MS,
        timeout: POSITION_TIMEOUT_MS,
      },
    )
  })
}

/** What to tell someone whose "Use my location" failed: why there is no position, or no place for it. */
export function positionErrorMessage(error: unknown): string {
  switch (error instanceof NoPositionError ? error.code : undefined) {
    case null:
      return m.geoUnsupported
    case 1:
      return m.geoDenied
    case 3:
      return m.geoTimeout
    default:
      return m.geoUnavailable
  }
}
