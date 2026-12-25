// When a day's UV peaks, for every place that names the time: the briefing, the pushes,
// the UV strip, the sun path and calendar events.

interface UVHour {
  hour: number
  uv: number
}

/**
 * The whole hour nearest the peak that falls in the hour `top`, usually the day's highest.
 *
 * An hour's UV is its mean (hourlyValues in forecast.ts), so the peak itself can be
 * anywhere in that hour. It lies toward the higher neighbour: when 1pm is higher than 11am, a peak
 * in the 12pm hour is close to 1pm (Los Angeles in June peaks at 12:55pm), so the time
 * named is the hour's end. Without both neighbours it is the hour's start.
 */
export function peakHour(hourly: readonly UVHour[], top: number): number {
  const uvAt = (hour: number) => hourly.find(h => h.hour === hour)?.uv
  const before = uvAt(top - 1)
  const after = uvAt(top + 1)
  return before !== undefined && after !== undefined && after > before ? top + 1 : top
}
