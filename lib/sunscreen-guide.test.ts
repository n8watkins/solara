import { describe, expect, it } from 'vitest'
import { withLocale } from '@solara/core/i18n'
import coreEs from '@solara/core/messages/es/core'
import sunscreenEs from '@solara/core/messages/es/sunscreen'
import { guideToday, type GuideHour } from './sunscreen-guide'

/** Hours from 9am with their forecast UV, and the clear sky's where the forecast has it. */
const day = (uv: number[], clearSky: (number | null | undefined)[] = []): GuideHour[] =>
  uv.map((value, i) => ({ hour: 9 + i, uv: value, clearSkyUV: clearSky[i] }))

describe("today's lines in the sunscreen guide", () => {
  it("names the clear sky when its number is the clear sky's", () => {
    expect(guideToday(day([1.1, 2.6, 1.9], [6, 10.9, 8]), 'medium')).toEqual([
      'SPF 50+ broad spectrum: under a clear sky, UV can reach 10.9 (Extreme) today.',
      'Add a shirt, a hat and sunglasses, and stay in the shade around midday.',
    ])
  })

  it('still does with the clear sky unknown for some hours', () => {
    // It said "UV can reach 10.9 today" beside a briefing whose peak was 2.6.
    for (const clearSky of [
      [null, 10.9, 8],
      [6, 10.9, undefined],
    ]) {
      expect(guideToday(day([1.1, 2.6, 1.9], clearSky), 'medium')[0]).toBe(
        'SPF 50+ broad spectrum: under a clear sky, UV can reach 10.9 (Extreme) today.',
      )
    }
    // The hour with the highest number is one the clear sky is unknown for.
    expect(guideToday(day([1.1, 6.2, 1.9], [3, null, 4]), 'medium')[0]).toBe(
      'SPF 30+ broad spectrum: UV can reach 6.2 (High) today.',
    )
  })

  it('speaks for the clear sky on a low day only when every hour is known', () => {
    expect(guideToday(day([0.4, 1.8, 0.9], [1, 2.2, 1.4]), 'fair')).toEqual([
      'Even under a clear sky, UV peaks at 2.2 (Low) today: most people need no sunscreen below UV 3.',
    ])
    expect(guideToday(day([0.4, 1.8, 0.9], [1, 2.2, null]), 'fair')).toEqual([
      'UV peaks at 2.2 (Low) today: most people need no sunscreen below UV 3.',
    ])
    expect(guideToday(day([0.4, 1.8, 0.9]), 'fair')).toEqual([
      'UV peaks at 1.8 (Low) today: most people need no sunscreen below UV 3.',
    ])
  })

  it('does not call a day low while hours in the middle of it are unknown', () => {
    const hours = day([1.6, 2.2, 2.3, 2.7, 2.8, 2.6, 2.1])
    const gap = hours.filter(({ hour }) => hour < 12 || hour >= 15)
    expect(guideToday(gap, 'medium')).toEqual([
      'Use SPF 30+ broad spectrum whenever UV is 3 or more, and SPF 50+ when it reaches 8.',
      'From UV 3, also wear a shirt, a hat and sunglasses; from UV 8, stay in the shade around midday.',
    ])
    expect(guideToday(gap, 'fair')[0]).toBe(
      'With type II skin, use SPF 50+ broad spectrum whenever UV is 3 or more.',
    )
    // The peak that is known already calls for protection: the day's own advice stands.
    const high = day([1.6, 4.2, 6.3, 7, 7.1]).filter(({ hour }) => hour !== 12)
    expect(guideToday(high, 'medium')[0]).toContain('UV can reach 7.1 (High) today.')
  })

  it('says each form in Spanish', () => {
    const lines = withLocale('es', { sunscreen: sunscreenEs, core: coreEs }, () => [
      guideToday(day([0.4, 1.8, 0.9], [1, 2.2, 1.4]), 'medium')[0],
      guideToday(day([0.4, 1.8, 0.9]), 'medium')[0],
      guideToday(day([1.1, 6.2, 1.9]), 'medium')[0],
    ])
    expect(lines).toEqual([
      'Incluso con cielo despejado, hoy el UV llega a 2.2 (Bajo): la mayoría de las personas no necesita protector solar con UV menor de 3.',
      'Hoy el UV llega a 1.8 (Bajo): la mayoría de las personas no necesita protector solar con UV menor de 3.',
      'FPS 30+ de amplio espectro: hoy el UV puede llegar a 6.2 (Alto).',
    ])
  })

  it('has no line for today without hours', () => {
    expect(guideToday([], 'fair')).toEqual([])
  })
})
