// What every screen reads of the weather: when rain counts as likely, and a temperature in
// words. Apart from weather-fit.ts (which re-exports it), whose limits only planning an
// activity needs, so a guest without activities does not download those.

/** A chance of rain (percent) from which an hour counts as "rain likely". */
export const RAIN_LIKELY_PERCENT = 50

/** A Celsius reading in a unit, rounded to a whole degree: "29°C", "84°F". */
export function formatTemperature(celsius: number, unit: 'celsius' | 'fahrenheit'): string {
  if (!Number.isFinite(celsius)) return '--'
  const value = Math.round(unit === 'fahrenheit' ? (celsius * 9) / 5 + 32 : celsius)
  // Never print "-0°".
  return `${value === 0 ? 0 : value}°${unit === 'fahrenheit' ? 'F' : 'C'}`
}
