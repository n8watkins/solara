import type { Ref } from 'react'
import { timeRange } from '@/lib/time'
import { formatUV } from '@solara/core'
import clsx from 'clsx'
import type { SafeWindow } from '@/lib/calendar'
import { rem, type Block } from '@/lib/calendar-grid'
import type { ChipVariant } from '@/lib/calendar-layout'
import type { UnitFormatters } from '@/lib/units'
import type { Activity } from '@/lib/types'
import m from '@/messages/calendar'

/** One line of chip text, cut with an ellipsis when it does not fit. */
const chipLine =
  'block max-w-full overflow-hidden text-ellipsis [white-space:nowrap] leading-[0.8125rem]'
/** The chip's title line. */
export const chipTitle = `${chipLine} text-11`
/** A time line under the chip title. */
export const chipTime = `${chipLine} text-[0.65625rem] font-medium tabular-nums`

/**
 * Shared by window chips and scheduled blocks: hover brightening, a focus ring, and an edge in
 * forced colors, which drop their fill. While its details are open, a block has the frame of a
 * chosen control there (`calendar-block`, app/globals.css).
 */
export const chipBase =
  'calendar-block absolute inset-x-0 m-0 flex flex-col overflow-hidden forced-colors:border transition-[filter,box-shadow] duration-[120ms] hover:brightness-112 focus-visible:outline-2'

/**
 * A lower-UV window in its activity's lane. A window that holds a scheduled
 * activity (`soft`) recedes to a tint, so the commitment inside it reads first.
 */
export default function CalendarWindowChip({
  ref,
  act,
  win,
  dayLabel,
  block,
  color,
  soft,
  selected,
  variant,
  fmt,
  startsNow,
  onToggle,
}: {
  ref: Ref<HTMLButtonElement>
  act: Activity
  win: SafeWindow
  dayLabel: string
  block: Block
  color: string
  soft: boolean
  selected: boolean
  variant: ChipVariant
  fmt: UnitFormatters
  /** A window under way, trimmed to start now: its start reads "now" (short and exact). */
  startsNow: boolean
  onToggle: () => void
}) {
  const full = variant === 'full'
  return (
    <button
      ref={ref}
      type="button"
      className={clsx(
        chipBase,
        'justify-start gap-px focus-visible:-outline-offset-3',
        full ? 'items-start px-1.5 py-1 text-left' : 'items-center px-px py-1 text-center',
        soft ? 'text-ink focus-visible:outline-accent' : 'text-white focus-visible:outline-white',
        !block.cutTop && 'rounded-t-md',
        !block.cutBottom && 'rounded-b-md',
        selected ? 'z-2' : 'z-1',
      )}
      data-testid="calendar-chip"
      data-soft={soft || undefined}
      data-from={win.from}
      data-to={win.to}
      aria-haspopup="dialog"
      aria-expanded={selected}
      title={`${act.name} · ${timeRange(fmt.time(win.from), fmt.time(win.to))}`}
      onClick={onToggle}
      style={{
        top: rem(block.top),
        height: rem(block.height),
        background: soft ? `${color}2e` : color,
        boxShadow: soft
          ? `inset 0 0 0 1px ${color}${selected ? '' : '99'}`
          : selected
            ? `inset 0 0 0 2px rgba(255,255,255,0.95), 0 0 0 1px ${color}`
            : 'inset 0 0 0 1px rgba(255,255,255,0.14)',
      }}
    >
      {/* A receded window's label would sit under the scheduled block; the block and
          the accessible name say it all. */}
      {!soft && (
        <ChipLabel
          act={act}
          win={win}
          variant={variant}
          lines={block.lines}
          fmt={fmt}
          startsNow={startsNow}
        />
      )}
      {/* The visible label is abbreviated, so the accessible name is this full
          description instead. */}
      <span data-sr-only className="sr-only">
        {m.windowSr(
          act.name,
          dayLabel,
          timeRange(fmt.time(win.from), fmt.time(win.to)),
          formatUV(win.peakUV),
        )}
      </span>
    </button>
  )
}

function ChipLabel({
  act,
  win,
  variant,
  lines,
  fmt,
  startsNow,
}: {
  act: Activity
  win: SafeWindow
  variant: ChipVariant
  lines: number
  fmt: UnitFormatters
  startsNow: boolean
}) {
  if (variant === 'full') {
    return (
      <>
        <span aria-hidden="true" className={`${chipTitle} font-[650]`}>
          {act.icon} {act.name}
        </span>
        {lines >= 2 && (
          <span aria-hidden="true" className={chipTime}>
            {timeRange(startsNow ? m.chipStartsNow : fmt.time(win.from), fmt.time(win.to))}
          </span>
        )}
      </>
    )
  }

  const label = variant === 'compact' ? fmt.compactHour : fmt.time
  return (
    <>
      <span
        aria-hidden="true"
        className="block max-w-full overflow-hidden text-12 [white-space:nowrap] leading-[0.875rem]"
      >
        {act.icon}
      </span>
      {lines >= 2 && (
        <span aria-hidden="true" className={chipTime}>
          {startsNow ? m.chipStartsNow : label(win.from)}
        </span>
      )}
      {lines >= 3 && (
        <span aria-hidden="true" className={chipTime}>
          {label(win.to)}
        </span>
      )}
    </>
  )
}
