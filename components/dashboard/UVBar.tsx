import type { Ref } from 'react'
import type { HourlyForecast } from '@/lib/types'
import { formatUV, uvBand, uvLabel } from '@/lib/weather'
import { useUnits } from '@/lib/use-units'
import VisuallyHidden from '../VisuallyHidden'
import { UV_BG } from './uv-classes'
import m from '@/messages/dashboard'

// One hour on the UV strip. Bars grow to fill the strip and never get narrower
// than UV_BAR_MIN_WIDTH (42px, in rem so it grows with its text; packages/core/src/uv-strip.ts); below that the strip scrolls.
// Bars snap to the middle, and the end bars to their edge, so the strip can rest
// at either end (where it sits before sunrise and after sunset).
const SLOT =
  'flex flex-[1_0_2.625rem] min-w-[2.625rem] flex-col items-center justify-center gap-[3px] py-3 px-0 rounded-[10px] snap-center first:snap-start last:snap-end'
/** The current hour's ring, outside the bar. Forced colors drop it: a line under its text there. */
const NOW_RING = 'shadow-[0_0_0_2px_var(--bg-card),0_0_0_3.5px_var(--text)] forced-colors:underline'

/**
 * An hour with UV data: a pressable bar in its band's color. The current hour's bar
 * can carry the live reading (`liveUV`), and then reads "Now" with that value, exactly as
 * the card's readout does, instead of the forecast for the top of the hour.
 */
export function UVBar({
  hour,
  isNow,
  liveUV,
  selected,
  tabStop,
  onSelect,
  ref,
}: {
  hour: HourlyForecast
  isNow: boolean
  liveUV?: number
  selected: boolean
  /** The strip's one Tab stop (a roving tabindex); the arrow keys reach the others. */
  tabStop: boolean
  onSelect: () => void
  ref?: Ref<HTMLButtonElement>
}) {
  const fmt = useUnits()
  const live = isNow && liveUV !== undefined
  const uv = live ? liveUV : hour.uv
  return (
    <button
      data-hour={hour.hour}
      ref={ref}
      onClick={onSelect}
      tabIndex={tabStop ? 0 : -1}
      aria-pressed={selected}
      className={`uv-bar ${SLOT} cursor-pointer border-2 text-uv-ink transition-[border-color] duration-[120ms] ${UV_BG[uvBand(uv)]} ${
        selected ? 'border-ink' : 'border-transparent'
      } ${isNow && !selected ? NOW_RING : ''}`}
    >
      {/* Read as "UV 6.0, High, at 10am, current hour" (or "UV 0.1, Low, Now"): hidden
          words fill in around the visible number and hour so the name contains both. */}
      <span className="text-13 font-bold leading-none">
        <VisuallyHidden>{m.chipUv}</VisuallyHidden>
        {formatUV(uv)}
        <VisuallyHidden>{m.chipLevel(uvLabel(uv))}</VisuallyHidden>
      </span>
      {live ? (
        <span className="text-10 leading-none">{m.chipNow}</span>
      ) : (
        <span className="text-10 leading-none">
          <VisuallyHidden>{m.chipAt(fmt.hour(hour.hour))}</VisuallyHidden>
          {fmt.hour(hour.hour)}
          {isNow && <VisuallyHidden>{m.chipCurrentHour}</VisuallyHidden>}
        </span>
      )}
    </button>
  )
}

/** An hour the forecast has no UV for: a non-interactive gap marker. */
export function UVGap({
  hour,
  isNow,
  ref,
}: {
  hour: number
  isNow: boolean
  ref?: Ref<HTMLDivElement>
}) {
  const fmt = useUnits()
  return (
    <div
      data-hour={hour}
      data-missing="true"
      ref={ref}
      className={`${SLOT} border-[1.5px] border-dashed border-line-strong text-ink-3 ${
        isNow ? NOW_RING : ''
      }`}
    >
      <span className="text-13 font-bold leading-none">
        <span aria-hidden="true">–</span>
        <VisuallyHidden>{m.chipNoData(fmt.hour(hour))}</VisuallyHidden>
      </span>
      <span className="text-10 leading-none">
        {fmt.hour(hour)}
        {isNow && <VisuallyHidden>{m.chipCurrentHour}</VisuallyHidden>}
      </span>
    </div>
  )
}
