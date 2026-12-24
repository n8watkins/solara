import { describe, expect, it } from 'vitest'
import { clockFormatterCount, instantInZone, isIanaTimeZone, wallClockAt } from './zoned-time'

/** The zone's name with the letters picked by the bits of `n` in upper case. */
const spelled = (name: string, n: number) =>
  Array.from(name, (c, bit) => ((n >> bit) & 1 ? c.toUpperCase() : c)).join('')

/** Every offset name with `sign`, such as +05:30, +0530 and +05. */
const offsets = (sign: string) =>
  Array.from({ length: 24 * 60 }, (_, i) => {
    const hour = String(Math.floor(i / 60)).padStart(2, '0')
    const minute = String(i % 60).padStart(2, '0')
    const names = [`${sign}${hour}:${minute}`, `${sign}${hour}${minute}`]
    return i % 60 ? names : [...names, `${sign}${hour}`]
  }).flat()

const NOON = Date.UTC(2026, 5, 15, 12)

describe('zone names', () => {
  it('share one formatter however they are spelled', () => {
    const before = clockFormatterCount()
    for (let i = 0; i < 5000; i += 1) {
      expect(isIanaTimeZone(spelled('america/argentina/ushuaia', i))).toBe(true)
    }
    expect(clockFormatterCount() - before).toBe(1)
    expect(wallClockAt(NOON, 'AMERICA/argentina/Ushuaia').hour).toBe(9)
  })

  it('need no formatter of their own when they are offsets', () => {
    const before = clockFormatterCount()
    const names = [...offsets('+'), ...offsets('-')]
    expect(names).toHaveLength(5808)
    for (const name of names) expect(isIanaTimeZone(name)).toBe(true)
    expect(clockFormatterCount() - before).toBeLessThanOrEqual(2)
  })

  it('read offsets as the engine does', () => {
    const at = Date.UTC(2026, 11, 31, 23, 59, 30, 500)
    for (const name of ['+05:30', '-0330', '+14', '-00:00', '+23:59', '-23:59']) {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: name,
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric',
        hourCycle: 'h23',
      }).formatToParts(at)
      const local = wallClockAt(at, name)
      for (const part of parts) {
        if (part.type !== 'literal') expect(local).toHaveProperty(part.type, Number(part.value))
      }
      expect(instantInZone(local, name)).toBe(at - 500)
    }
  })

  it('are refused when the engine refuses them', () => {
    expect(isIanaTimeZone('Asia/Kolkata')).toBe(true)
    // The Kelvin sign's lower case is a plain "k".
    expect(isIanaTimeZone('Asia/\u212Aolkata')).toBe(false)
    for (const name of ['+24:00', '+05:60', '+5', '+053', '05:30', '+05:30:00', 'Asia', '']) {
      expect(isIanaTimeZone(name)).toBe(false)
    }
    expect(() => wallClockAt(NOON, 'Not/AZone')).toThrow(RangeError)
  })
})
