'use client'
import { timeRange } from '@/lib/time'
import { ExternalLink } from 'lucide-react'
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import type { ScheduledActivity } from '@solara/core'
import { eventFit, type ActivityDayPlan } from '@solara/core/next-slot'
import { CalendarAuthError } from '@/lib/gcal'
import { durationHours, scheduledSpan, startOptions } from '@/lib/scheduled'
import { useScheduled } from '@/lib/scheduled-context'
import { useUnits } from '@/lib/use-units'
import type { Activity } from '@/lib/types'
import BottomSheet, { SheetActions, SheetClose, sheetAction } from './BottomSheet'
import { TooLongLine } from './dashboard/BurnFitLine'
import ChangeTimePanel, { sheetPanel } from './scheduled/ChangeTimePanel'
import ScheduledPill from './scheduled/ScheduledPill'
import ScheduledTile from './scheduled/ScheduledTile'
import core from '@solara/core/messages/core'
import m from '@/messages/calendar'

interface Props {
  item: ScheduledActivity
  /** The activity it was scheduled for, when it still exists. */
  activity?: Activity
  color: string
  /** The forecast location's zone: times show and change in it. */
  timeZone: string
  /** "Today", "Tomorrow" or the date, for the item's day. */
  dayLabel: string
  /**
   * The activity's plan for that day, whose windows (already trimmed to now on today) hold
   * the start times offered; null without a forecast for the day.
   */
  plan: ActivityDayPlan | null
  /** Fractional "now" on today; -1 on other days. */
  nowHour: number
  onClose: () => void
  /** Called with a message after a change, for the parent's status line. */
  onDone?: (message: string) => void
}

type Mode = 'view' | 'change' | 'remove'

const bodyText = 'text-13 leading-[1.5] text-ink-2'

function problem(error: unknown): string {
  return error instanceof CalendarAuthError ? m.reconnectGoogle : m.couldNotReachChange
}

/**
 * Details of a scheduled activity, as a bottom sheet: when it is, a link to the
 * event in Google Calendar, and changing its time or removing it.
 */
export default function ScheduledSheet({
  item,
  activity,
  color,
  timeZone,
  dayLabel,
  plan,
  nowHour,
  onClose,
  onDone,
}: Props) {
  const fmt = useUnits()
  const scheduled = useScheduled()
  const titleId = useId()
  const sheetRef = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState<Mode>('view')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const span = scheduledSpan(item, timeZone)
  const hours = durationHours(item)
  const options = startOptions(plan?.windows ?? [], hours, nowHour)
  const current = Math.round(span.from * 60) / 60
  const [choice, setChoice] = useState<number | null>(null)
  const picked = choice ?? (options.includes(current) ? current : (options[0] ?? null))
  const name = activity?.name ?? item.title
  const icon = activity?.icon ?? item.icon

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === 'Escape' && !busy) onClose()
  })
  // Focus moves into the sheet and returns to whatever opened it when it closes.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    sheetRef.current?.focus()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (opener?.isConnected) opener.focus()
    }
  }, [])

  async function run(action: () => Promise<void>, message: string, close: boolean) {
    setBusy(true)
    setError(null)
    try {
      await action()
      setMode('view')
      setChoice(null)
      onDone?.(message)
      if (close) onClose()
    } catch (err) {
      setError(problem(err))
    } finally {
      setBusy(false)
    }
  }

  function saveTime() {
    if (picked === null || picked === current) return
    void run(
      () =>
        scheduled.reschedule(item, {
          dateStr: span.date,
          start: picked,
          end: picked + hours,
          timeZone,
        }),
      m.movedTo(name, fmt.time(picked)),
      false,
    )
  }

  function removeEvent() {
    void run(() => scheduled.remove(item), m.removedFrom(name), true)
  }

  return (
    <BottomSheet ref={sheetRef} labelledBy={titleId} testId="scheduled-sheet">
      <div className="flex items-start gap-3">
        <ScheduledTile color={color}>{icon}</ScheduledTile>
        <div className="min-w-0 flex-1">
          <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-15 font-semibold text-ink">
            <span id={titleId}>{name}</span>
            <ScheduledPill />
          </p>
          <p className="mt-0.5 mb-0 text-13 text-ink-2 tabular-nums">
            {dayLabel} · {timeRange(fmt.time(span.from), fmt.time(span.to))}
          </p>
        </div>
        <SheetClose onClose={onClose} disabled={busy} />
      </div>

      {mode === 'view' && (
        <>
          <p className={`${bodyText} mt-3`}>{m.onGoogleCalendar}</p>
          <TooLongLine at={plan && eventFit(plan, span)} className="mt-2" />
          <SheetActions>
            <a
              className={`${sheetAction} btn-primary col-span-full`}
              href={item.htmlLink}
              target="_blank"
              rel="noopener noreferrer"
            >
              {m.openInGoogle} <ExternalLink size={14} />
            </a>
            <button
              type="button"
              className={sheetAction}
              onClick={() => {
                setError(null)
                setMode('change')
              }}
            >
              {m.changeTime}
            </button>
            <button
              type="button"
              className={`${sheetAction} text-danger`}
              aria-label={m.removeFromCalendar}
              onClick={() => {
                setError(null)
                setMode('remove')
              }}
            >
              {m.remove}
            </button>
          </SheetActions>
        </>
      )}

      {mode === 'change' && (
        <ChangeTimePanel
          id={`${titleId}-start`}
          today={dayLabel === core.today}
          options={options}
          hours={hours}
          picked={picked}
          pickedFit={
            plan && picked !== null
              ? eventFit(plan, span, { from: picked, to: picked + hours })
              : null
          }
          current={current}
          busy={busy}
          onPick={setChoice}
          onCancel={() => setMode('view')}
          onSave={saveTime}
        />
      )}

      {mode === 'remove' && (
        <div className={sheetPanel}>
          <p className={bodyText}>{m.removeConfirm}</p>
          <SheetActions>
            <button
              type="button"
              className={sheetAction}
              disabled={busy}
              onClick={() => setMode('view')}
            >
              {m.keepIt}
            </button>
            <button
              type="button"
              className="btn min-h-10 justify-center border-none bg-danger text-white hover:brightness-110 dark:text-[#1a1208]"
              disabled={busy}
              onClick={removeEvent}
            >
              {busy ? m.removing : m.remove}
            </button>
          </SheetActions>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2.5 mb-0 text-12 leading-[1.45] text-danger">
          {error}
        </p>
      )}
    </BottomSheet>
  )
}
