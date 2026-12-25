import type { ReactNode } from 'react'
import { ExternalLink } from 'lucide-react'
import type { ScheduledActivity, ScheduledSpan } from '@/lib/scheduled'
import { useUnits } from '@/lib/use-units'
import ScheduledPill from '../scheduled/ScheduledPill'
import { timeRange } from '@/lib/time'
import m from '@/messages/activities'

const ACTION = 'btn px-[9px] py-[5px] text-11 no-underline'

/** A scheduled Google Calendar event on an activity card: open it or manage it. */
export default function ScheduledCardRow({
  item,
  span,
  activityName,
  onManage,
  children,
}: {
  item: ScheduledActivity
  span: ScheduledSpan
  activityName: string
  onManage?: (item: ScheduledActivity) => void
  /** Whether the activity fits the burn time at the event's time, on a line of its own. */
  children?: ReactNode
}) {
  const fmt = useUnits()
  const range = timeRange(fmt.time(span.from), fmt.time(span.to))
  return (
    // A solid green edge reads as a commitment, next to the suggested windows.
    <div
      className="flex flex-wrap items-center gap-2.5 rounded-[9px] border border-[#047857] bg-surface-card px-2.5 py-2 shadow-[inset_3px_0_0_#047857] dark:border-[#34d399] dark:shadow-[inset_3px_0_0_#34d399]"
      data-testid="scheduled-card-row"
      data-event-id={item.eventId}
    >
      <div className="flex-[1_0_auto]">
        <ScheduledPill />
        <span className="mt-0.5 block text-14 font-[750] whitespace-nowrap text-ink tabular-nums">
          {range}
        </span>
      </div>
      <div className="flex shrink-0 gap-[5px]">
        <a
          className={ACTION}
          href={item.htmlLink}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={m.openScheduled(activityName, range)}
        >
          {m.open} <ExternalLink size={13} />
        </a>
        {onManage && (
          <button
            type="button"
            className={ACTION}
            aria-haspopup="dialog"
            onClick={() => onManage(item)}
            aria-label={m.manageScheduled(activityName, range)}
          >
            {m.manage}
          </button>
        )}
      </div>
      {children}
    </div>
  )
}
