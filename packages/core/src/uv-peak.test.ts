import { describe, expect, it } from 'vitest'
import { peakHour } from './uv-peak'

const row = (hour: number, uv: number) => ({ hour, uv })

/** Hourly means of a day whose UV peaks at the fractional hour `top`. */
function dayPeakingAt(top: number) {
  const uvAt = (t: number) =>
    Math.abs(t - top) >= 7 ? 0 : 9 * Math.cos(((t - top) / 14) * Math.PI)
  return Array.from({ length: 15 }, (_, i) => {
    let sum = 0
    for (let minute = 0; minute < 60; minute++) sum += uvAt(6 + i + (minute + 0.5) / 60)
    return row(6 + i, sum / 60)
  })
}

describe('peakHour', () => {
  it('names the hour end or start, whichever the higher neighbour is on', () => {
    expect(peakHour([row(11, 8.2), row(12, 9.4), row(13, 9)], 12)).toBe(13)
    expect(peakHour([row(11, 9), row(12, 9.4), row(13, 8.2)], 12)).toBe(12)
  })

  it('names the hour start for equal or unknown neighbours', () => {
    expect(peakHour([row(12, 9), row(13, 9.4), row(14, 9)], 13)).toBe(13)
    expect(peakHour([row(12, 9), row(13, 9.4)], 13)).toBe(13)
    expect(peakHour([row(13, 9.4), row(14, 9)], 13)).toBe(13)
    expect(peakHour([], 12)).toBe(12)
  })

  it('is the whole hour nearest the peak, wherever in its hour that is', () => {
    for (let minute = 11 * 60; minute <= 14 * 60; minute += 5) {
      const top = minute / 60
      const day = dayPeakingAt(top)
      const highest = day.reduce((best, h) => (h.uv > best.uv ? h : best))
      expect(Math.abs(peakHour(day, highest.hour) - top)).toBeLessThanOrEqual(0.5 + 1e-9)
    }
  })
})
