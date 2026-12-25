import { formatUV } from '@solara/core'
import { Fragment } from 'react'
import { Bell, CloudSun, X } from 'lucide-react'
import type { ActivityDayPlan } from '@solara/core/next-slot'
import type { UpcomingSlot } from '@solara/core/planner'
import type { WeatherSpan } from '@solara/core/weather-fit'
import { dayPhrase as phraseForDay } from '@/lib/dashboard-view'
import { useUnits } from '@/lib/use-units'
import { useUpsellDismissal } from '@/lib/upsell'
import WeatherNote from './WeatherNote'
import { timeRange } from '@/lib/time'
import BurnFitLine from './BurnFitLine'
import { windowLabelText } from '@solara/core/recommendation'
import m from '@/messages/activities'

/**
 * The dashboard's lead: the selected day's best window, or a clear "no
 * lower-UV slot" headline when UV stays too high, so a phone user gets the
 * actionable answer before any of the detail cards.
 */
export default function HeroSlot({
  plan,
  isToday,
  dateLabel,
  allElapsed,
  hoursInDark = false,
  weather = [],
  dayPhrase,
  next,
  laterDaysVisible,
  onPlanTomorrow,
  onMorningAlert,
}: {
  /** The soonest plan with a slot, or null when no activity has one. */
  plan: ActivityDayPlan | null
  isToday: boolean
  dateLabel: string
  /** Today had matching windows, but every one has passed. */
  allElapsed: boolean
  /** Every activity's preferred hours fall in the dark on this day (ActivityDayPlan.hoursInDark). */
  hoursInDark?: boolean
  /**
   * With no slot: the rain or heat that took an activity's slot away
   * (ActivityDayPlan.weather of a plan the weather left without one); empty otherwise.
   */
  weather?: readonly WeatherSpan[]
  dayPhrase: string
  /** Once today's windows have passed: the soonest slot on a later visible day. */
  next: UpcomingSlot | null
  /** The plan shows days after today (false on the guest plan, which shows today only). */
  laterDaysVisible: boolean
  /** Opens the plans dialog, offered when later days are not part of the plan. */
  onPlanTomorrow: () => void
  /** Offers this slot as a morning alert (Pro); absent when the plan has alerts. */
  onMorningAlert?: () => void
}) {
  const fmt = useUnits()
  const [alertDismissed, dismissAlert] = useUpsellDismissal('morning-alert')
  if (plan?.slot) {
    const { activity, slot } = plan
    return (
      <div
        className="card border-[0.5px] border-brand/30 bg-transparent bg-[linear-gradient(180deg,rgba(249,115,22,0.10),rgba(249,115,22,0.04))]"
        data-testid="hero-slot"
        data-activity={activity.id}
        data-start={slot.start}
        data-end={slot.end}
      >
        {/* "Start now" rides on the label's row, so the time keeps the card's full width:
            whole hours stay on one line from 320 px, and a longer time breaks after its dash.
            The detail line wraps between its parts rather than cutting any of them off. */}
        <div className="flex min-h-[18px] items-center justify-between gap-2">
          {/* Named for the activity, not "lower-UV": with SPF an activity's slot can
              peak at High, and the label must stay true (REVIEW8 QA L4). */}
          <p className="section-label min-w-0 text-accent">
            {isToday ? m.nextSlotFor(activity.name) : m.slotForOn(activity.name, dateLabel)}
          </p>
          {plan.startsNow && <span className="badge badge-safe shrink-0">{m.startNow}</span>}
        </div>
        <div className="mt-2 flex items-center gap-x-3.5 tight:flex-wrap">
          <span className="shrink-0 text-32" aria-hidden="true">
            {activity.icon}
          </span>
          <div className="min-w-0 flex-1 tight:basis-full">
            <p data-testid="hero-time" className="text-24 leading-[1.1] font-[750] text-ink">
              {/* The space after the dash may break: a no-break one would start the next line. */}
              {timeRange(fmt.time(slot.start), fmt.time(slot.end)).replace('–\u00a0', '– ')}
            </p>
            <p data-testid="hero-detail" className="mt-[3px] text-13 leading-[1.35] text-ink-2">
              {/* Each part stays whole; a line can break only after a dot. The label
                  above names the activity. */}
              {[windowLabelText(slot.windowLabel), m.peakUv(formatUV(slot.peakUV))].map(
                (part, i) => (
                  <Fragment key={i}>
                    {i > 0 && '\u00a0· '}
                    <span className="whitespace-nowrap">{part}</span>
                  </Fragment>
                ),
              )}
            </p>
          </div>
        </div>
        {/* Only when the slot needs sunscreen or is too long: the card says the rest. */}
        {plan.fit && plan.fit.verdict !== 'fits' && (
          <BurnFitLine fit={plan.fit} move={plan.fitMove} className="mt-2.5" />
        )}
        {/* Only when the weather moved the slot: the reason it is not the lowest-UV hour. */}
        {plan.weatherMoved && <WeatherNote spans={plan.weather} className="mt-2.5" />}
        {onMorningAlert && !alertDismissed && (
          <div
            role="status"
            className="mt-3 -mb-1 flex items-center justify-between gap-2 border-t-[0.5px] border-brand/20 pt-2"
          >
            <button
              type="button"
              onClick={onMorningAlert}
              className="-ml-1 flex min-h-8 items-center gap-1.5 rounded-lg px-1 text-left text-13 leading-[1.35] font-semibold text-accent"
            >
              <Bell size={15} className="shrink-0" />
              {/* One run of text, so on a narrow phone it wraps with "Pro" beside the
                  last word instead of leaving the badge stranded on its own. */}
              <span>
                {m.morningAlertStart}{' '}
                <span className="whitespace-nowrap">
                  {m.morningAlertEnd}{' '}
                  <span className="ml-0.5 inline-block rounded-full bg-accent-soft px-1.5 py-px align-[1px] text-10 leading-[1.4] font-extrabold tracking-[0.05em] uppercase">
                    {m.pro}
                  </span>
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={dismissAlert}
              aria-label={m.notNowMorningAlerts}
              title={m.notNow}
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-17 text-ink-3"
            >
              <X size={17} />
            </button>
          </div>
        )}
      </div>
    )
  }
  // The briefing above names the day's peak, so this card only says what to do:
  // once today is over (the label says so), what comes next.
  const rain = weather.some(span => span.kind === 'rain')
  const title = !allElapsed
    ? hoursInDark
      ? m.noDaylight
      : weather.length
        ? rain
          ? m.rainInLowHours
          : m.heatInLowHours
        : m.uvAboveLimits
    : next
      ? m.nextActivity(
          next.activity.name,
          phraseForDay(false, next.label),
          fmt.time(next.slot.start),
        )
      : laterDaysVisible
        ? m.noLaterDay
        : m.doneForToday
  // Solara plans outdoor time in daylight only, so hours before sunrise or after sunset
  // never get a slot, however low their UV.
  const body = allElapsed
    ? null
    : hoursInDark
      ? m.plansInDaylight
      : weather.length
        ? null
        : m.checkEarlyLate
  return (
    <div
      className="card border-[0.5px] border-line-strong bg-surface-metric"
      data-testid="hero-empty"
    >
      <p className="section-label">
        {allElapsed ? m.noSlotLeftToday : m.noMatchingSlot(dayPhrase)}
      </p>
      <div className="mt-[9px] flex items-center gap-3.5">
        <CloudSun size={30} strokeWidth={1.75} className="shrink-0 text-ink-3" />
        <div className="min-w-0 flex-1">
          <p className="text-18 leading-[1.15] font-bold text-ink">{title}</p>
          {body && <p className="mt-[3px] text-13 leading-[1.4] text-ink-3">{body}</p>}
          {/* Why the rest of the day has no slot: rain or heat, not the UV. */}
          {!hoursInDark && <WeatherNote spans={weather} className="mt-1.5" />}
          {allElapsed && !laterDaysVisible && (
            <button
              type="button"
              onClick={onPlanTomorrow}
              className="mt-1 -ml-1 flex min-h-8 items-center rounded-lg px-1 text-left text-13 font-semibold text-accent"
            >
              {m.signInPlanTomorrow}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
