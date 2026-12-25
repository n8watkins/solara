import type { TimeFit } from '@solara/core/sun-safety'
import { useUnits } from '@/lib/use-units'
import { timeRange } from '@/lib/time'
import { SheetActions, sheetAction } from '../BottomSheet'
import { TooLongLine } from '../dashboard/BurnFitLine'
import m from '@/messages/calendar'

/** An inset panel inside a sheet, for a step such as changing the time or confirming. */
export const sheetPanel =
  'mt-3.5 rounded-xl border-[0.5px] border-line-strong bg-surface-subtle p-3'

/** "Change time" for a scheduled activity: a start inside the day's lower-UV windows. */
export default function ChangeTimePanel({
  id,
  today,
  options,
  hours,
  picked,
  pickedFit,
  current,
  busy,
  onPick,
  onCancel,
  onSave,
}: {
  /** Id for the select, so its label points at it. */
  id: string
  /** The item is today (the label then says "today's"). */
  today: boolean
  /** Start hours that fit the duration inside a window. */
  options: number[]
  /** Duration in hours. */
  hours: number
  picked: number | null
  /** Whether the activity fits the burn time at `picked`; the panel says when it is too long. */
  pickedFit: TimeFit | null
  /** The current start, rounded to the minute. */
  current: number
  busy: boolean
  onPick: (start: number) => void
  onCancel: () => void
  onSave: () => void
}) {
  const fmt = useUnits()
  return (
    <div className={sheetPanel}>
      {options.length > 0 ? (
        <>
          <label className="mb-1.5 block text-12 font-semibold text-ink-2" htmlFor={id}>
            {today ? m.newStartToday : m.newStartDay}
          </label>
          <select
            id={id}
            className="w-full px-2.5 py-2 text-14"
            value={picked ?? ''}
            disabled={busy}
            onChange={e => onPick(Number(e.target.value))}
          >
            {options.map(h => (
              <option key={h} value={h}>
                {timeRange(fmt.time(h), fmt.time(h + hours))}
              </option>
            ))}
          </select>
          {/* Announced when a pick brings it up. */}
          <div aria-live="polite">
            <TooLongLine at={pickedFit} className="mt-2" />
          </div>
        </>
      ) : (
        <p className="text-12 leading-[1.45] text-ink-3">{m.noOtherStart}</p>
      )}
      <SheetActions>
        <button type="button" className={sheetAction} disabled={busy} onClick={onCancel}>
          {m.cancel}
        </button>
        <button
          type="button"
          className={`${sheetAction} btn-primary`}
          disabled={busy || picked === null || picked === current}
          onClick={onSave}
        >
          {busy ? m.saving : m.saveTime}
        </button>
      </SheetActions>
    </div>
  )
}
