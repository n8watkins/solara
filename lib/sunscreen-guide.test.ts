import { describe, expect, it } from 'vitest'
import { withLocale } from '@solara/core/i18n'
import coreEs from '@solara/core/messages/es/core'
import sunscreenEs from '@solara/core/messages/es/sunscreen'
import { guideToday, type GuideHour } from './sunscreen-guide'

/**
 * A whole day, 6am to 9pm: from 11am these forecast UVs, and the clear sky's where the
 * forecast has it; 0.2 in every other hour.
 */
const day = (uv: number[], clearSky: (number | null | undefined)[] = []): GuideHour[] =>
  Array.from({ length: 15 }, (_, i) => {
    const at = i - 5
    return at in uv
      ? { hour: 6 + i, uv: uv[at]!, clearSkyUV: clearSky[at] }
      : { hour: 6 + i, uv: 0.2, clearSkyUV: 0.2 }
  })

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

  it('does not call a day low while an hour its peak can fall in is unknown', () => {
    const hours = day([1.6, 2.2, 1.9])
    const low = 'UV peaks at 2.2 (Low) today: most people need no sunscreen below UV 3.'
    expect(guideToday(hours, 'fair')).toEqual([low])
    const cut: Record<string, (hour: number) => boolean> = {
      'a hole at midday': hour => hour < 12 || hour >= 15,
      'nothing after 10am': hour => hour <= 10,
      'nothing before 1pm': hour => hour >= 13,
      'one hour missing': hour => hour !== 16,
    }
    for (const [what, known] of Object.entries(cut)) {
      const some = hours.filter(({ hour }) => known(hour))
      expect(guideToday(some, 'medium'), what).toEqual([
        'Use SPF 30+ broad spectrum whenever UV is 3 or more, and SPF 50+ when it reaches 8.',
        'From UV 3, also wear a shirt, a hat and sunglasses; from UV 8, stay in the shade around midday.',
      ])
      expect(guideToday(some, 'fair')[0], what).toBe(
        'With type II skin, use SPF 50+ broad spectrum whenever UV is 3 or more.',
      )
    }
    // The day's highest UV is never in the early morning or the evening.
    for (const other of [8, 19]) {
      expect(
        guideToday(
          hours.filter(({ hour }) => hour !== other),
          'fair',
        ),
      ).toEqual([low])
    }
    // The peak that is known already calls for protection: the day's own advice stands.
    const high = day([4.2, 6.3, 7, 7.1]).filter(({ hour }) => hour !== 12)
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
