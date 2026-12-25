import {
  Clock,
  CloudRain,
  Share2,
  ShieldCheck,
  Sun,
  Thermometer,
  Timer,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react'
import type * as ShareCode from '@/lib/share'
import { useStatusFlash } from '@/hooks/useStatusFlash'
import type { DailyBriefingView } from '@/lib/briefing-view'
import m from '@/messages/dashboard'
import { withMessages } from '@/lib/i18n'

/** A closed-up time range in a briefing line ("7pm–8pm"), kept by split() as its own part. */
const RANGE = /(\S+–\S+)/

/**
 * "Today at a glance": the day's peak UV, the best lower-UV window for the plan,
 * the burn time at the peak and one line of advice, from the shared briefing in
 * @solara/core. After dark it briefs tomorrow, so it leads the dashboard at night.
 */
export default function DailyBriefing({
  view,
  onSignIn,
  folded = false,
  toldAbove = false,
}: {
  view: DailyBriefingView
  /** Opens the plans dialog; offered when the briefed day is beyond the plan. */
  onSignIn: () => void
  /** Inside the design preview's first card, which has the frame and the heading. */
  folded?: boolean
  /** That card already gives this day's burn time and advice: say them once. */
  toldAbove?: boolean
}) {
  const status = useStatusFlash(4500)
  const { heading, briefing, locked, shareTitle, shareText } = view

  async function share() {
    // The share code loads in the background soon after the page loads
    // (components/deferred.tsx), so the share sheet still opens within the tap.
    let code: typeof ShareCode
    try {
      code = await withMessages(['activities'], () => import('@/lib/share'))
    } catch {
      status.flash(m.shareFailed)
      return
    }
    let result: Awaited<ReturnType<typeof code.shareOrCopy>>
    try {
      result = await code.shareOrCopy(shareTitle, shareText, `${window.location.origin}/app/`)
    } catch {
      // AbortError: the share sheet was dismissed.
      return
    }
    status.flash(
      result === 'shared'
        ? m.sharedBriefing
        : result === 'copied'
          ? m.copiedBriefing
          : m.shareUnsupported,
    )
  }

  const rows: { icon: LucideIcon; text: string | null; id: string; warning?: boolean }[] = locked
    ? []
    : [
        { id: 'peak', icon: Sun, text: briefing.lines.peak },
        { id: 'window', icon: Clock, text: briefing.lines.window },
        // What the window's activity needs to fit the burn time (ROADMAP item 56).
        { id: 'fit', icon: TriangleAlert, text: briefing.lines.fit, warning: true },
        {
          id: 'weather',
          icon: briefing.weather?.kind === 'heat' ? Thermometer : CloudRain,
          text: briefing.lines.weather,
        },
        { id: 'burn', icon: Timer, text: toldAbove ? null : briefing.lines.burn },
        { id: 'tip', icon: ShieldCheck, text: toldAbove ? null : briefing.lines.tip },
      ]

  const shareButton = !locked && (
    <button
      type="button"
      onClick={() => void share()}
      className="-mr-1.5 flex min-h-8 items-center gap-1.5 rounded-lg px-1.5 text-13 font-semibold text-accent"
    >
      <Share2 size={15} aria-hidden />
      {m.share}
    </button>
  )

  return (
    <section
      className={folded ? undefined : 'card py-3.5'}
      aria-label={folded ? heading : undefined}
      aria-labelledby={folded ? undefined : 'briefing-heading'}
      data-testid="daily-briefing"
      data-day={briefing.date}
    >
      {!folded && (
        <div className="flex min-h-8 items-center justify-between gap-2 tight:flex-wrap">
          <h2 id="briefing-heading" className="section-label">
            {heading}
          </h2>
          {shareButton}
        </div>
      )}
      {locked ? (
        <div className="mt-1">
          <p className="text-14 leading-[1.45] text-ink-2">{m.briefingLocked}</p>
          <button
            type="button"
            onClick={onSignIn}
            className="mt-1 -ml-1 flex min-h-8 items-center rounded-lg px-1 text-left text-13 font-semibold text-accent"
          >
            {m.signInToPlanTomorrow}
          </button>
        </div>
      ) : (
        <ul className="mt-1.5 grid gap-x-6 gap-y-2 md:grid-cols-2">
          {rows.map(({ id, icon: Icon, text, warning }) =>
            text ? (
              <li
                key={id}
                data-line={id}
                className="flex items-start gap-2.5 max-[11rem]:flex-col max-[11rem]:gap-0.5 text-14 leading-[1.4] text-ink-2"
              >
                <Icon
                  size={17}
                  aria-hidden
                  className={`mt-px shrink-0 ${warning ? 'text-warning' : 'text-accent'}`}
                />
                <span className="min-w-0">
                  {/* A time range ("7pm–8pm") never breaks at its dash. */}
                  {text.split(RANGE).map((part, i) =>
                    i % 2 ? (
                      <span key={i} className="whitespace-nowrap">
                        {part}
                      </span>
                    ) : (
                      part
                    ),
                  )}
                </span>
              </li>
            ) : null,
          )}
        </ul>
      )}
      {folded && shareButton && <div className="mt-1.5 -ml-1.5 flex">{shareButton}</div>}
      {status.message && (
        <p role="status" className="mt-2 text-12 text-accent">
          {status.message}
        </p>
      )}
    </section>
  )
}
