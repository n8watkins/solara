'use client'
import { useState } from 'react'
import type { PlaceSearchMiss } from '@/components/PlaceSearch'
import { devicePosition, positionErrorMessage } from './device-position'
import { locationFromCoordinates } from './geocoding'
import type { Location } from './types'
import { useLookup } from './use-lookup'
import m from '@/messages/setup'

/**
 * Place search (components/PlaceSearch.tsx) and "use current location" for
 * Settings. A chosen or located place goes to `onFound`; a failure leaves a short
 * message in `error`.
 */
export function useSettingsLocation(onFound: (location: Location) => void) {
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  const lookup = useLookup<Location>({
    onAnswer: onFound,
    onError: reason => setError(positionErrorMessage(reason)),
  })

  /** Something else is typed or searched for: what was asked before no longer counts. */
  function startOver() {
    lookup.drop()
    setError(null)
  }

  function changeQuery(value: string) {
    startOver()
    setQuery(value)
  }

  function choose(location: Location) {
    startOver()
    setQuery('')
    onFound(location)
  }

  function missed(reason: PlaceSearchMiss) {
    setError(reason === 'none' ? m.cityNotFound : m.searchUnavailable)
  }

  function locate() {
    setError(null)
    lookup.start(async () => {
      const here = await devicePosition()
      return locationFromCoordinates(here.lat, here.lon)
    })
  }

  return {
    query,
    changeQuery,
    startOver,
    loading: lookup.waiting,
    error,
    choose,
    missed,
    locate,
  }
}
