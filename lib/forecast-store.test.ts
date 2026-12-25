import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ForecastStore, type ForecastStoreOptions } from './forecast-store'
import type { ForecastData, Location } from './types'

const LA: Location = { lat: 34.05, lon: -118.24, city: 'Los Angeles', region: 'California' }
const SD: Location = { lat: 32.72, lon: -117.16, city: 'San Diego', region: 'California' }
const STALE_MS = 30 * 60 * 1000
const T0 = Date.UTC(2026, 5, 15, 17)

function forecast(fetchedAt: number, uv = 5): ForecastData {
  return {
    timezone: 'America/Los_Angeles',
    fetchedAt,
    current: { uv, tempC: 20, condition: 'Clear' },
    days: [],
  }
}

/** A fetch that the test answers by hand, one request at a time. */
function controlledFetch() {
  const calls: {
    location: Location
    signal: AbortSignal
    resolve: (data: ForecastData) => void
    reject: (error: unknown) => void
  }[] = []
  const fetchForecast = vi.fn(
    (location: Location, signal: AbortSignal) =>
      new Promise<ForecastData>((resolve, reject) => {
        calls.push({ location, signal, resolve, reject })
        signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      }),
  )
  return { calls, fetchForecast }
}

function store(overrides: Partial<ForecastStoreOptions> = {}) {
  return new ForecastStore({
    fetchForecast: () => Promise.reject(new Error('unexpected fetch')),
    readCache: () => null,
    keyOf: location => `${location.lat},${location.lon}`,
    staleMs: STALE_MS,
    now: () => Date.now(),
    ...overrides,
  })
}

/** Lets pending promise callbacks run. */
const settle = () => vi.advanceTimersByTimeAsync(0)

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(T0)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('ForecastStore', () => {
  it('starts from the persisted cache and does not fetch a fresh one', () => {
    const { fetchForecast } = controlledFetch()
    const cached = forecast(T0 - 5 * 60 * 1000)
    const forecasts = store({ fetchForecast, readCache: () => cached })
    const stop = forecasts.subscribe(LA, () => {})
    expect(forecasts.getState(LA)).toMatchObject({ data: cached, pending: false, error: false })
    expect(fetchForecast).not.toHaveBeenCalled()
    stop()
  })

  it('shows a stale cached forecast while it fetches a fresh one', async () => {
    const { calls, fetchForecast } = controlledFetch()
    const cached = forecast(T0 - 45 * 60 * 1000, 3)
    const forecasts = store({ fetchForecast, readCache: () => cached })
    const listener = vi.fn()
    forecasts.subscribe(LA, listener)
    expect(forecasts.getState(LA).data).toBe(cached)
    expect(calls).toHaveLength(1)

    const fresh = forecast(T0, 7)
    calls[0]!.resolve(fresh)
    await settle()
    expect(forecasts.getState(LA)).toMatchObject({ data: fresh, updatedAt: T0, error: false })
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('is pending until the first forecast arrives, and keeps one state object per change', async () => {
    const { calls, fetchForecast } = controlledFetch()
    const forecasts = store({ fetchForecast })
    const before = forecasts.getState(LA)
    forecasts.subscribe(LA, () => {})
    expect(forecasts.getState(LA)).toBe(before)
    expect(before).toMatchObject({ data: undefined, pending: true, error: false })
    calls[0]!.resolve(forecast(T0))
    await settle()
    expect(forecasts.getState(LA)).not.toBe(before)
    expect(forecasts.getState(LA).pending).toBe(false)
  })

  it('shares one request between screens showing the same place', () => {
    const { fetchForecast } = controlledFetch()
    const forecasts = store({ fetchForecast })
    forecasts.subscribe(LA, () => {})
    forecasts.subscribe({ ...LA }, () => {})
    forecasts.refetch(LA)
    expect(fetchForecast).toHaveBeenCalledTimes(1)
  })

  it('aborts the request when no screen shows the place any more', async () => {
    const { calls, fetchForecast } = controlledFetch()
    const forecasts = store({ fetchForecast })
    const stopLA = forecasts.subscribe(LA, () => {})
    forecasts.subscribe(SD, () => {})
    stopLA()
    expect(calls[0]!.signal.aborted).toBe(true)
    expect(calls[1]!.signal.aborted).toBe(false)
    await settle()
    // An abort is not an error, and the place fetches again when shown again.
    expect(forecasts.getState(LA)).toMatchObject({ error: false, pending: true })
    forecasts.subscribe(LA, () => {})
    expect(calls).toHaveLength(3)
  })

  it('retries a failed request once, then reports the error and keeps the last forecast', async () => {
    const { calls, fetchForecast } = controlledFetch()
    const cached = forecast(T0 - 45 * 60 * 1000)
    const forecasts = store({ fetchForecast, readCache: () => cached })
    forecasts.subscribe(LA, () => {})
    calls[0]!.reject(new Error('503'))
    await settle()
    expect(calls).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1000)
    expect(calls).toHaveLength(2)
    calls[1]!.reject(new Error('503'))
    await settle()
    expect(forecasts.getState(LA)).toMatchObject({ data: cached, error: true, pending: false })

    // A later success clears the error.
    forecasts.refetch(LA)
    calls[2]!.resolve(forecast(T0))
    await settle()
    expect(forecasts.getState(LA)).toMatchObject({ error: false, updatedAt: T0 })
  })

  it('reports an error without data as no longer pending', async () => {
    const { calls, fetchForecast } = controlledFetch()
    const forecasts = store({ fetchForecast })
    forecasts.subscribe(LA, () => {})
    calls[0]!.reject(new Error('down'))
    await vi.advanceTimersByTimeAsync(1000)
    calls[1]!.reject(new Error('down'))
    await settle()
    expect(forecasts.getState(LA)).toMatchObject({ data: undefined, error: true, pending: false })
  })

  it('keeps trying every minute after a failure while shown, and stops when not (REVIEW8 QA L5)', async () => {
    const { calls, fetchForecast } = controlledFetch()
    const forecasts = store({ fetchForecast })
    const stop = forecasts.subscribe(LA, () => {})
    calls[0]!.reject(new Error('down'))
    await vi.advanceTimersByTimeAsync(1000)
    calls[1]!.reject(new Error('down'))
    await settle()
    expect(calls).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(59_000)
    expect(calls).toHaveLength(2)
    await vi.advanceTimersByTimeAsync(1000)
    expect(calls).toHaveLength(3)
    // The failure stays on screen while the automatic tries run.
    expect(forecasts.getState(LA)).toMatchObject({ error: true, pending: false })
    calls[2]!.reject(new Error('down'))
    await vi.advanceTimersByTimeAsync(1000)
    calls[3]!.reject(new Error('down'))
    await settle()
    stop()
    await vi.advanceTimersByTimeAsync(10 * 60_000)
    expect(calls).toHaveLength(4)
  })

  it('a retry someone asks for shows loading until it answers, then the forecast', async () => {
    const { calls, fetchForecast } = controlledFetch()
    const forecasts = store({ fetchForecast })
    forecasts.subscribe(LA, () => {})
    calls[0]!.reject(new Error('down'))
    await vi.advanceTimersByTimeAsync(1000)
    calls[1]!.reject(new Error('down'))
    await settle()
    forecasts.refetch(LA)
    expect(forecasts.getState(LA)).toMatchObject({ error: false, pending: true })
    calls[2]!.resolve(forecast(T0))
    await settle()
    expect(forecasts.getState(LA)).toMatchObject({ error: false, pending: false, updatedAt: T0 })
    // No automatic try is left over once it succeeded.
    await vi.advanceTimersByTimeAsync(60_000)
    expect(calls).toHaveLength(3)
  })

  it('refreshes every stale period while shown, and stops when no longer shown', async () => {
    const { calls, fetchForecast } = controlledFetch()
    const forecasts = store({ fetchForecast, readCache: () => forecast(T0) })
    const stop = forecasts.subscribe(LA, () => {})
    expect(calls).toHaveLength(0)
    await vi.advanceTimersByTimeAsync(STALE_MS)
    expect(calls).toHaveLength(1)
    calls[0]!.resolve(forecast(Date.now()))
    await settle()
    stop()
    await vi.advanceTimersByTimeAsync(3 * STALE_MS)
    expect(calls).toHaveLength(1)
  })

  describe("once the device's clock is put back", () => {
    const HOUR = 3_600_000
    const FAST = 3 * HOUR

    /** A store whose forecast for LA, shown by a screen, loaded at T0 on a clock 3 h fast. */
    async function loadedOnFastClock() {
      const { calls, fetchForecast } = controlledFetch()
      const forecasts = store({ fetchForecast })
      forecasts.checkClock()
      vi.setSystemTime(T0 + FAST)
      const stop = forecasts.subscribe(LA, () => {})
      calls[0]!.resolve({ ...forecast(T0 + FAST, 1), providerTime: T0 })
      await settle()
      return { calls, fetchForecast, forecasts, stop }
    }

    it("counts one from a fast clock from the provider's time and fetches a new one", async () => {
      const { calls, fetchForecast, forecasts, stop } = await loadedOnFastClock()
      // As long as the clock is fast, nothing changes.
      vi.setSystemTime(T0 + FAST + 60_000)
      forecasts.checkClock()
      expect(forecasts.getState(LA).updatedAt).toBe(T0 + FAST)
      expect(fetchForecast).toHaveBeenCalledTimes(1)

      vi.setSystemTime(T0 + HOUR)
      forecasts.checkClock()
      expect(forecasts.getState(LA)).toMatchObject({ updatedAt: T0, data: { current: { uv: 1 } } })
      expect(fetchForecast).toHaveBeenCalledTimes(2)
      calls[1]!.resolve(forecast(T0 + HOUR))
      await settle()
      forecasts.checkClock()
      expect(forecasts.getState(LA)).toMatchObject({ updatedAt: T0 + HOUR, error: false })
      expect(fetchForecast).toHaveBeenCalledTimes(2)
      stop()
    })

    it("asks once, also when only the proxy's earlier copy comes back", async () => {
      const { calls, fetchForecast, forecasts, stop } = await loadedOnFastClock()
      vi.setSystemTime(T0 + HOUR)
      forecasts.checkClock()
      calls[1]!.resolve(forecast(T0 - HOUR))
      await settle()
      forecasts.checkClock()
      expect(fetchForecast).toHaveBeenCalledTimes(2)
      stop()
    })

    it('also does when the time it was dated by has passed', async () => {
      const { fetchForecast, forecasts, stop } = await loadedOnFastClock()
      vi.setSystemTime(T0 + 4 * HOUR + FAST)
      forecasts.checkClock()
      vi.setSystemTime(T0 + 4 * HOUR)
      forecasts.checkClock()
      expect(forecasts.getState(LA).updatedAt).toBe(T0)
      expect(fetchForecast).toHaveBeenCalledTimes(2)
      stop()
    })

    it('also does when the clock was only fast for the request', async () => {
      const { fetchForecast, forecasts, stop } = await loadedOnFastClock()
      vi.setSystemTime(T0 + 60_000)
      forecasts.checkClock()
      // A minute old: nothing newer is needed.
      expect(forecasts.getState(LA).updatedAt).toBe(T0)
      expect(fetchForecast).toHaveBeenCalledTimes(1)
      stop()
    })

    it('also does for a place no screen shows, and fetches nothing for it', async () => {
      const { fetchForecast, forecasts, stop } = await loadedOnFastClock()
      stop()
      vi.setSystemTime(T0 + HOUR)
      forecasts.checkClock()
      expect(forecasts.getState(LA).updatedAt).toBe(T0)
      expect(fetchForecast).toHaveBeenCalledTimes(1)
    })

    it('fetches one from a fast clock again when a screen shows it again', async () => {
      const { fetchForecast, forecasts, stop } = await loadedOnFastClock()
      stop()
      // The page slept meanwhile: 15 minutes later by the clock, which is right now.
      vi.setSystemTime(T0 + FAST + HOUR / 4)
      forecasts.subscribe(LA, () => {})()
      expect(fetchForecast).toHaveBeenCalledTimes(2)
    })

    it('leaves one from a right clock as it is until the new one is here', async () => {
      const { calls, fetchForecast } = controlledFetch()
      const forecasts = store({ fetchForecast })
      const stop = forecasts.subscribe(LA, () => {})
      calls[0]!.resolve(forecast(T0))
      await settle()
      const shown = forecasts.getState(LA)
      vi.setSystemTime(T0 - FAST)
      forecasts.checkClock()
      forecasts.checkClock()
      expect(forecasts.getState(LA)).toBe(shown)
      expect(fetchForecast).toHaveBeenCalledTimes(2)
      stop()
    })

    it('refreshes a cached one dated in the future as soon as a screen shows it', () => {
      const { fetchForecast } = controlledFetch()
      const forecasts = store({ fetchForecast, readCache: () => forecast(T0 + FAST) })
      const stop = forecasts.subscribe(LA, () => {})
      expect(fetchForecast).toHaveBeenCalledTimes(1)
      stop()
    })
  })

  it('clear() drops everything, aborts requests and restarts the places still shown', async () => {
    const { calls, fetchForecast } = controlledFetch()
    let cache: ForecastData | null = forecast(T0 - 45 * 60 * 1000)
    const forecasts = store({ fetchForecast, readCache: () => cache })
    const listener = vi.fn()
    forecasts.subscribe(LA, listener)
    expect(calls).toHaveLength(1)

    cache = null
    forecasts.clear()
    expect(calls[0]!.signal.aborted).toBe(true)
    expect(listener).toHaveBeenCalled()
    expect(forecasts.getState(LA)).toMatchObject({ data: undefined, pending: true })
    // The screen still showing Los Angeles gets a fresh request.
    expect(calls).toHaveLength(2)
    calls[1]!.resolve(forecast(T0))
    await settle()
    expect(forecasts.getState(LA).data?.fetchedAt).toBe(T0)
    // The old request's late answer can never land.
    calls[0]!.resolve(forecast(T0 - 1))
    await settle()
    expect(forecasts.getState(LA).data?.fetchedAt).toBe(T0)
  })

  it('forgets a place nobody has shown for a while', () => {
    const readCache = vi.fn(() => forecast(T0))
    const forecasts = store({ readCache })
    forecasts.subscribe(LA, () => {})()
    forecasts.getState(LA)
    expect(readCache).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(30 * 60 * 1000)
    forecasts.getState(LA)
    expect(readCache).toHaveBeenCalledTimes(2)
  })
})
