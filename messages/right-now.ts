// The direct answer at the top of the dashboard ("can I go out now, for how long, and with
// what protection?"), in the design preview (ROADMAP item 61). The rules and the advice are
// the ones in docs/SUNSCREEN.md; lib/right-now.ts picks the sentences.
import { defineMessages } from '@solara/core/i18n'

const NBSP = '\u00a0'

export default defineMessages('rightNow', {
  // Above the UV number.
  uvNow: 'UV now',
  uvAt: (time: string) => `UV at ${time}`,
  peakUv: 'Peak UV',

  // The answer.
  fineToGo: 'Fine to go out',
  fineWithProtection: 'Fine to go out with sun protection',
  shadeUntil: (time: string | null) =>
    time ? `Keep to the shade until about ${time}` : 'Keep to the shade',
  /** An older forecast: never said as if it were a reading. */
  lowExpectedAt: (time: string) => `Low UV expected at ${time}`,
  sunIsDown: 'Fine to go out: the sun is down',
  sunNotUp: "Fine to go out: the sun isn't up yet",
  noReading: 'No UV reading for this hour',
  dayLow: (day: string) => `${day}: little sun protection needed`,
  dayProtect: (day: string) => `${day}: go out with sun protection`,
  dayShade: (day: string, from: string, to: string) =>
    `${day}: keep to the shade from ${from} to ${to}`,

  // How long.
  /** A skin type as the one who burns: "fair skin". */
  whoSkin: (skin: string) => `${skin}`,
  burn: (who: string, duration: string) =>
    `Without protection, ${who} can burn in about ${duration}.`,
  burnOldForecast: (who: string, duration: string) =>
    `By an older forecast, ${who} can burn in about ${duration} without protection.`,
  burnAtPeak: (time: string, who: string, duration: string) =>
    `At the peak, around ${time}, ${who} can burn in about ${duration} without protection.`,
  tooLowToBurn: 'The UV is too low to burn.',
  tooLowUntil: (when: string) => `The UV is too low to burn until about ${when}.`,

  // What protection.
  protect: (spf: number, until: string | null) =>
    `Use SPF${NBSP}${spf}+, a shirt, a hat and sunglasses${until ? ` until about ${until}` : ''}.`,
  /** The clouds keep the UV down, and the advice is for a clear sky. */
  protectIfClear: (spf: number, until: string | null) =>
    `The sky can clear: use SPF${NBSP}${spf}+, a shirt, a hat and sunglasses${until ? ` until about ${until}` : ''}.`,
  protectFromTo: (spf: number, from: string, to: string) =>
    `Use SPF${NBSP}${spf}+, a shirt, a hat and sunglasses from ${from} to ${to}.`,
  noSunscreenUntil: (time: string, uv: number) =>
    `Most people need no sunscreen until about ${time}, when UV reaches ${uv}.`,
  noSunscreenRest: 'Most people need no sunscreen: UV stays low for the rest of the day.',
  noSunscreenAllDay: 'Most people need no sunscreen: UV stays low all day.',
  protectUnknown: (spf: number) =>
    `Going out in daylight? Protect your skin as if the UV were very high: SPF${NBSP}${spf}+, a shirt, a hat and sunglasses.`,
})
