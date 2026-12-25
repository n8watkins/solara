// The travel prompt's check (ROADMAP item 54), loaded on demand once the dashboard shows:
// only when location permission is already granted, it reads the device's position once
// and, when it is far from the shown place, names the place to offer. It never asks for
// permission.
import { decideTravelPrompt } from '@solara/core/travel'
import { devicePosition } from './device-position'
import { namedLocationAt } from './geocoding'
import { readTravel, type TravelOwner } from './travel-place'
import type { Location } from './types'

/**
 * Whether this site already has location permission. False without the Permissions API
 * (nothing is ever asked from here), and for "prompt" and "denied".
 */
export async function locationAlreadyAllowed(): Promise<boolean> {
  try {
    if (!('geolocation' in navigator) || !navigator.permissions?.query) return false
    const status = await navigator.permissions.query({ name: 'geolocation' })
    return status.state === 'granted'
  } catch {
    return false
  }
}

/**
 * The place to offer ("You seem to be in <place>. Show UV here?"), or null to say nothing:
 * permission not already granted, no position, near the shown place, a "Not now" area,
 * or no name for the place. The position itself is never stored.
 */
export async function placeToOffer({
  owner,
  shown,
  places,
  now = Date.now(),
}: {
  owner: TravelOwner
  /** The place the app shows now. */
  shown: Location
  /** Home and the other saved places. */
  places: readonly Location[]
  now?: number
}): Promise<Location | null> {
  if (!(await locationAlreadyAllowed())) return null
  const device = await devicePosition().catch(() => null)
  if (!device) return null
  const decision = decideTravelPrompt({
    device,
    shown,
    places,
    notNow: readTravel(owner).notNow,
    now,
  })
  if (decision.kind === 'none') return null
  if (decision.kind === 'saved') return decision.place
  return namedLocationAt(device.lat, device.lon).catch(() => null)
}
