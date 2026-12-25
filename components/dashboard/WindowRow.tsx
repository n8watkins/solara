import { formatUV } from '@solara/core'
import type { PlannedSlot } from '@solara/core/next-slot'
import type { SafeActivityWindow } from '@/lib/types'
import { useUnits } from '@/lib/use-units'
import VisuallyHidden from '../VisuallyHidden'
import { windowLabelText, type WindowLabel } from '@solara/core/recommendation'
import { timeRange } from '@/lib/time'
import { TooLongLine } from './BurnFitLine'
import m from '@/messages/activities'

const ACTION = 'btn px-[9px] py-[5px] text-11'

/** One lower-UV window on an activity card, with Share and calendar actions. */
export default function WindowRow({
  win,
  adds,
  isBest,
  cloudNote,
  onShare,
  calendarHref,
  onSchedule,
}: {
  win: SafeActivityWindow
  /**
   * The slot the calendar button adds, for the row to say when the activity is too long in
   * it; null when the card says it already.
   */
  adds: PlannedSlot | null
  isBest: boolean
  cloudNote?: boolean
  onShare: () => void
  calendarHref?: string
  /** Adds this window to Google Calendar as a scheduled activity (replaces the link). */
  onSchedule?: () => void
}) {
  const fmt = useUnits()
  const range = timeRange(fmt.time(win.from), fmt.time(win.to))
  const calendarLabel = (
    <>
      {m.cal}
      <VisuallyHidden>{m.calAdd(range)}</VisuallyHidden>
    </>
  )
  return (
    <div
      data-testid="activity-window"
      data-from={win.from}
      data-to={win.to}
      className={`flex flex-wrap items-center gap-[9px] rounded-[10px] px-2.5 py-2 ${
        isBest
          ? 'border-[1.5px] border-accent bg-brand/8'
          : 'border-[0.5px] border-line-strong bg-surface-metric'
      }`}
    >
      <div className="min-w-0 flex-1 tight:basis-full">
        {/* The time range never breaks inside itself; BEST wraps below it as a unit
            when a narrow card has no room beside it. */}
        <div className="flex flex-wrap items-baseline gap-x-[7px]">
          <span className="text-13 font-bold whitespace-nowrap text-ink">{range}</span>
          {isBest && (
            <span className="text-10 font-[750] tracking-[0.05em] whitespace-nowrap text-accent uppercase">
              {m.best}
            </span>
          )}
        </div>
        {/* Wraps after the dot rather than cutting the peak off ("Atardecer · UV má..." at
            320 px in Spanish); each part stays whole. */}
        <span className="block text-11 text-ink-3">
          <span className="whitespace-nowrap">{windowLabelText(win.label as WindowLabel)}</span>
          {'\u00a0· '}
          <span className="whitespace-nowrap">{m.peakUv(formatUV(win.peakUV))}</span>
          {cloudNote ? m.ifCloudsHold : ''}
        </span>
      </div>
      {/* Read before the calendar button, shown on a line of its own below the row. */}
      {adds && (onSchedule || calendarHref) && (
        <TooLongLine
          at={adds}
          time={{ from: adds.start, to: adds.end }}
          className="order-last basis-full"
        />
      )}
      <div className="flex shrink-0 gap-[5px]">
        <button className={ACTION} onClick={onShare} aria-label={m.shareNamed(range)}>
          {m.share}
        </button>
        {onSchedule ? (
          <button className={ACTION} onClick={onSchedule}>
            {calendarLabel}
          </button>
        ) : (
          calendarHref && (
            <a
              className={`${ACTION} no-underline`}
              href={calendarHref}
              target="_blank"
              rel="noopener noreferrer"
            >
              {calendarLabel}
            </a>
          )
        )}
      </div>
    </div>
  )
}
