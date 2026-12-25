import type { Translation } from '@solara/core/i18n'
import { las, punto } from '@solara/core/messages/es/grammar'
import type rightNow from '../right-now'

const NBSP = '\u00a0'

export default {
  uvNow: 'UV ahora',
  uvAt: time => `UV a ${las(time)}`,
  peakUv: 'UV máximo',

  fineToGo: 'Puedes salir',
  fineWithProtection: 'Puedes salir con protección solar',
  shadeUntil: time =>
    time ? `Quédate a la sombra hasta cerca de ${las(time)}` : 'Quédate a la sombra',
  lowExpectedAt: time => `Se espera un UV bajo a ${las(time)}`,
  sunIsDown: 'Puedes salir: el sol ya se puso',
  sunNotUp: 'Puedes salir: todavía no amanece',
  noReading: 'No hay dato de UV para esta hora',
  dayLow: day => `${day}: casi no necesitas protección solar`,
  dayProtect: day => `${day}: sal con protección solar`,
  dayShade: (day, from, to) => `${day}: quédate a la sombra de ${las(from)} a ${las(to)}`,

  whoSkin: skin => `la ${skin}`,
  burn: (who, duration) => `Sin protección, ${who} puede quemarse en aproximadamente ${duration}.`,
  burnOldForecast: (who, duration) =>
    `Según un pronóstico anterior, ${who} puede quemarse en aproximadamente ${duration} sin protección.`,
  burnAtPeak: (time, who, duration) =>
    `En el máximo, hacia ${las(time)}, ${who} puede quemarse en aproximadamente ${duration} sin protección.`,
  tooLowToBurn: 'El UV es demasiado bajo para quemarte.',
  tooLowUntil: when => punto(`El UV es demasiado bajo para quemarte hasta cerca de ${las(when)}`),

  protect: (spf, until) =>
    punto(
      `Usa FPS${NBSP}${spf}+, camisa, sombrero y lentes de sol${until ? ` hasta cerca de ${las(until)}` : ''}`,
    ),
  protectIfClear: (spf, until) =>
    punto(
      `El cielo puede despejarse: usa FPS${NBSP}${spf}+, camisa, sombrero y lentes de sol${until ? ` hasta cerca de ${las(until)}` : ''}`,
    ),
  protectFromTo: (spf, from, to) =>
    punto(`Usa FPS${NBSP}${spf}+, camisa, sombrero y lentes de sol de ${las(from)} a ${las(to)}`),
  noSunscreenUntil: (time, uv) =>
    `La mayoría de las personas no necesita protector solar hasta cerca de ${las(time)}, cuando el UV llega a ${uv}.`,
  noSunscreenRest:
    'La mayoría de las personas no necesita protector solar: el UV sigue bajo el resto del día.',
  noSunscreenAllDay:
    'La mayoría de las personas no necesita protector solar: el UV sigue bajo todo el día.',
  protectUnknown: spf =>
    `¿Vas a salir de día? Protégete la piel como si el UV fuera muy alto: FPS${NBSP}${spf}+, camisa, sombrero y lentes de sol.`,
} satisfies Translation<typeof rightNow>

/** Safety advice: a native speaker checks every sentence of it (docs/i18n/es-review.md). */
export const needsReview: (keyof typeof rightNow)[] = [
  'fineToGo',
  'fineWithProtection',
  'shadeUntil',
  'lowExpectedAt',
  'sunIsDown',
  'sunNotUp',
  'noReading',
  'dayLow',
  'dayProtect',
  'dayShade',
  'burn',
  'burnOldForecast',
  'burnAtPeak',
  'tooLowToBurn',
  'tooLowUntil',
  'protect',
  'protectIfClear',
  'protectFromTo',
  'noSunscreenUntil',
  'noSunscreenRest',
  'noSunscreenAllDay',
  'protectUnknown',
]
