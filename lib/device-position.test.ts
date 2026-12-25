import { afterEach, describe, expect, it, vi } from 'vitest'
import { devicePosition, NoPositionError, positionErrorMessage } from './device-position'

afterEach(() => vi.unstubAllGlobals())

function answerWith(answer: (ok: PositionCallback, fail: PositionErrorCallback) => void) {
  const getCurrentPosition = vi.fn(
    (ok: PositionCallback, fail: PositionErrorCallback, _options?: PositionOptions) =>
      answer(ok, fail),
  )
  vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } })
  return getCurrentPosition
}

/** What "Use my location" says when the position fails. */
const failure = () => devicePosition().then(() => null, positionErrorMessage)

describe('devicePosition', () => {
  it('asks once for a recent position, and gives up after 15 seconds', async () => {
    const asked = answerWith(ok => ok({ coords: { latitude: 1.5, longitude: 2.5 } } as never))
    await expect(devicePosition()).resolves.toEqual({ lat: 1.5, lon: 2.5 })
    expect(asked).toHaveBeenCalledOnce()
    expect(asked.mock.calls[0]?.[2]).toMatchObject({ timeout: 15_000, maximumAge: 600_000 })
  })

  it('says why "Use my location" failed', async () => {
    const refuse = (code: number) => answerWith((_ok, fail) => fail({ code } as never))
    refuse(1)
    await expect(failure()).resolves.toMatch(/turned off for this site/)
    refuse(2)
    await expect(failure()).resolves.toMatch(/couldn't be found/)
    refuse(3)
    await expect(failure()).resolves.toMatch(/took too long/)
    vi.stubGlobal('navigator', {})
    await expect(devicePosition()).rejects.toBeInstanceOf(NoPositionError)
    await expect(failure()).resolves.toMatch(/can't share your location/)
  })

  it("never shows a failure's own words", () => {
    expect(positionErrorMessage(new TypeError('x is undefined'))).toMatch(/couldn't be found/)
  })
})
