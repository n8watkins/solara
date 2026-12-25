import { withLocale } from '@solara/core/i18n'
import coreEs from '@solara/core/messages/es/core'
import { describe, expect, it } from 'vitest'
import app from '@/messages/app'
import appEs from '@/messages/es/app'
import { forecastStamp } from './offline'
import { zonedNow } from './time'
import { formatClockTime } from './units'

const ZONE = 'America/Los_Angeles'
const NOW = Date.parse('2026-06-15T10:30:00-07:00')
const now = zonedNow(ZONE, NOW)

describe('forecastStamp', () => {
  it('says the time for a forecast from today, in the location zone and display units', () => {
    const at = Date.parse('2026-06-15T09:15:00-07:00')
    expect(forecastStamp(at, now, hours => formatClockTime(hours, '12h'))).toBe('at 9:15am')
    expect(forecastStamp(at, now, hours => formatClockTime(hours, '24h'))).toBe('at 09:15')
    // The device zone never matters: the same instant in Tokyo's clock is another day.
    expect(forecastStamp(at, zonedNow('Asia/Tokyo', NOW), h => formatClockTime(h))).toBe(
      'at 1:15am',
    )
  })

  it('names yesterday and older days', () => {
    const yesterday = Date.parse('2026-06-14T21:05:00-07:00')
    expect(forecastStamp(yesterday, now, h => formatClockTime(h))).toBe('yesterday at 9:05pm')
    const older = Date.parse('2026-06-12T08:00:00-07:00')
    expect(forecastStamp(older, now, h => formatClockTime(h))).toBe('on Jun 12 at 8am')
  })

  it('completes the notices in both languages', () => {
    const stamps = () =>
      ['2026-06-15T09:15', '2026-06-14T13:00', '2026-06-12T08:00'].map(at =>
        forecastStamp(Date.parse(`${at}:00-07:00`), now, h => formatClockTime(h, '12h')),
      )
    expect(stamps().map(app.offlineWithForecast)).toEqual([
      "You're offline. Showing the forecast updated at 9:15am.",
      "You're offline. Showing the forecast updated yesterday at 1pm.",
      "You're offline. Showing the forecast updated on Jun 12 at 8am.",
    ])
    withLocale('es', { app: appEs, core: coreEs }, () => {
      expect(stamps().map(stamp => app.offlineWithForecast(stamp))).toEqual([
        'Estás sin conexión. Se muestra el pronóstico actualizado a las 9:15\u00a0a.m.',
        'Estás sin conexión. Se muestra el pronóstico actualizado ayer a la 1\u00a0p.m.',
        expect.stringMatching(
          /^Estás sin conexión\. Se muestra el pronóstico actualizado el 12 (de )?jun\.? a las 8\u00a0a\.m\.$/,
        ),
      ])
      expect(app.forecastStale(stamps()[1]!)).toBe(
        'Se muestra el pronóstico actualizado ayer a la 1\u00a0p.m. Uno más reciente se cargará solo.',
      )
    })
  })
})
