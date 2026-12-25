'use client'
import { useEffect, useEffectEvent, useState } from 'react'
import type { User } from 'firebase/auth'
import type {
  Activity,
  WeatherResponse,
  UserPreferences,
  DayWeather,
  TierLevel,
  HourlyForecast,
} from '@/lib/types'
import { useUnits } from '@/lib/use-units'
import { useOpenSettings } from '@/lib/open-settings'
import { useStatusFlash } from '@/hooks/useStatusFlash'
import { useCalendarBusy } from '@/hooks/useCalendarBusy'
import { nowHourOf } from '@solara/core/zoned-time'
import { sunPhaseAt } from '@solara/core'
import {
  busyByDate,
  dashboardAccess,
  dayHourText,
  dayPhrase,
  nextHourWhere,
  sunDown,
  todayOver,
  uvReadout,
} from '@/lib/dashboard-view'
import { briefingView } from '@/lib/briefing-view'
import type { SlotRecommendation } from '@solara/core/scheduler'
import { useScheduled } from '@/lib/scheduled-context'
import {
  ActivityPlanGate,
  EventsSection,
  HeroSlot,
  PricingModal,
  ScheduledDetails,
  SharedItem,
  SunscreenTimer,
  useActivityPlanning,
  VitaminDLog,
} from './deferred'
import ActivitiesSection from './dashboard/ActivitiesSection'
import DailyBriefing from './dashboard/DailyBriefing'
import DayPicker from './dashboard/DayPicker'
import ExposureMetrics from './dashboard/ExposureMetrics'
import VitaminDLogButton from './dashboard/VitaminDLogButton'
import { vitaminDLogEnabled } from '@/lib/vitamin-d-switch'
import type { ActivityToLog } from '@/lib/vitamin-d-view'
import type { BodyArea } from '@solara/core/sunscreen'
import { planningFor } from '@solara/core/planning-for'
import UVCard from './dashboard/UVCard'
import Skeleton from './Skeleton'
import { isStoreBuild } from '@/lib/store-build'
import { SHARED_PARAM, sharedId } from '@/lib/app-routes'
import m from '@/messages/dashboard'
import app from '@/messages/app'
import core from '@solara/core/messages/core'
import { withMessages } from '@/lib/i18n'
import { preview } from '@/lib/preview-parts'

/** The share id the app was opened with, if any. */
function sharedIdInUrl(): string | null {
  return sharedId(new URLSearchParams(window.location.search).get(SHARED_PARAM))
}

interface Props {
  /** The signed-in account, for checkout from the Pro plans dialog. */
  user?: User | null
  weather: WeatherResponse
  prefs: UserPreferences
  displayTier?: TierLevel
  onPrefsUpdate: (prefs: UserPreferences) => void
  onRefresh: () => void
  selectedDay: DayWeather | null
  onSelectDay: (day: DayWeather | null) => void
}

/**
 * The dashboard. A plan with activities shows once the activity plan's parts have
 * loaded (ActivityPlanGate in components/deferred.tsx), with the loading skeleton until
 * then.
 */
export default function Dashboard(props: Props) {
  return (
    <ActivityPlanGate needed={props.prefs.activities.length > 0} fallback={<Skeleton />}>
      <DashboardView {...props} />
    </ActivityPlanGate>
  )
}

function DashboardView({
  user,
  weather,
  prefs,
  displayTier,
  onPrefsUpdate,
  onRefresh,
  selectedDay,
  onSelectDay,
}: Props) {
  const status = useStatusFlash(4500)
  const [showPricing, setShowPricing] = useState(false)
  // The hour being inspected, shared by the sun path and the UV strip so a tap on
  // either keeps both in sync. null falls back to "now" (today) or the day's peak.
  const [focusedHour, setFocusedHour] = useState<HourlyForecast | null>(null)
  const fmt = useUnits()
  const openSettings = useOpenSettings()
  const scheduled = useScheduled()
  // Finds the activities' slots; with activities it has loaded before this paints.
  const planner = useActivityPlanning()
  const [openEventId, setOpenEventId] = useState<string | null>(null)
  // The vitamin D log while open, with the finished activity its "Log it" logs, if any.
  const [vitaminDLog, setVitaminDLog] = useState<{ activity: ActivityToLog | null } | null>(null)
  const [shareId, setShareId] = useState(sharedIdInUrl)
  // A shared calendar link, for the linked calendars form (on Pro).
  const [sharedLink, setSharedLink] = useState<string | null>(null)
  // "Now" is the forecast location's wall clock, never the device's. The
  // fractional "now" (rounded up to 5 minutes) is the earliest start any
  // recommendation on today may offer, and where the sun sits on the arc.
  const nowHour = nowHourOf(weather.now)

  // The design preview's first card (lib/preview-switch.ts); none in the normal app.
  const RightNow = preview.parts?.RightNow
  const seenTier = preview.parts?.tomorrow ? 'free' : displayTier
  const access = dashboardAccess(weather, prefs, seenTier, selectedDay)
  const { accessibleDays, visibleForecast } = access
  const day = access.selectedDay
  const calendar = useCalendarBusy(accessibleDays)

  const hourly = day ? day.hourly : weather.today
  const isToday = !day
  // The shown day's hours with the sun up: no slot is offered in the dark.
  const shownDay = day ?? weather.forecast.find(d => d.dateStr === weather.now.date)
  const daylight = shownDay?.daylight

  // Switching days clears the scrubbed hour so the arc and strip snap back to
  // "now" (or the new day's peak) rather than pointing at a stale hour.
  const activeDayKey = day?.dateStr ?? 'today'
  const [focusDayKey, setFocusDayKey] = useState(activeDayKey)
  if (focusDayKey !== activeDayKey) {
    setFocusDayKey(activeDayKey)
    setFocusedHour(null)
  }
  // Guard against a focus left over from another day's array identity.
  const focused = focusedHour && hourly.includes(focusedHour) ? focusedHour : null
  // One person's skin type, or a group's most sensitive (planningFor in packages/core/src/prefs.ts).
  const planning = planningFor(prefs)
  const readout = uvReadout(weather, hourly, isToday, focused, planning.skinType, fmt.hour)
  const { peakUV, peakHour } = readout

  const dateLabel = day?.label ?? core.today
  const activeDateStr = day?.dateStr ?? weather.forecast[0]?.dateStr ?? ''
  const busy = busyByDate(calendar.busy, visibleForecast, weather.timezone)
  // One plan per activity for the selected day; the hero, the cards and their share
  // and calendar buttons all read from it, and PlanAhead runs the same function.
  const dayPlans = planner
    ? prefs.activities.map(a =>
        planner.planActivityDay(hourly, a, planning.skinType, {
          nowHour: isToday ? nowHour : -1,
          busy: busy[activeDateStr] ?? [],
          daylight,
        }),
      )
    : []
  const heroPlan = planner ? planner.soonestPlan(dayPlans) : null
  const allElapsed = isToday && dayPlans.some(p => p.elapsed) && !heroPlan
  // Once today is done, the hero names the next slot the plan can see (never a
  // section the plan does not show).
  const laterDaysVisible = accessibleDays > 1
  const hasActivities = prefs.activities.length > 0
  const nextSlot =
    allElapsed && planner
      ? planner.nextSlotAfterToday(
          weather.forecast,
          prefs.activities,
          planning.skinType,
          accessibleDays,
          busy,
        )
      : null
  // After dark (or before sunrise) today: the readout and metrics say so and when UV
  // comes back, instead of a bare "0.0 Low" and dashes. Whether the sun is up comes
  // from the place's sunrise and sunset, not from the UV (REVIEW6 L7).
  const sun = prefs.location
    ? sunPhaseAt(prefs.location, weather.timezone, weather.now.epochMs)
    : null
  const down = isToday ? sunDown(weather, nowHour, sun) : null
  // After sunset today is over: the briefing turns to tomorrow and leads the dashboard
  // in place of the hero, which has nothing left today. Both read this one notion.
  const over = todayOver(weather, nowHour, sun)
  const briefing = briefingView({
    weather,
    selectedDay: day,
    nowHour,
    todayOver: over,
    activities: prefs.activities,
    skinType: planning.skinType,
    laterDaysVisible,
    city: prefs.location?.city ?? '',
    formatTime: fmt.time,
    formatTemp: fmt.temp,
    briefActivities: planner?.briefActivities ?? null,
  })
  const showHero = hasActivities && !(isToday && over)
  const fromHour = (test: (uv: number) => boolean) => {
    const at = isToday ? nextHourWhere(weather, nowHour, test) : null
    return at ? dayHourText(at, fmt.hour) : null
  }
  // Every upsell opens the same plans dialog.
  const openPlans = () => setShowPricing(true)
  // Pro offers open the plans; an app store build sells nothing, so it has none
  // (lib/store-build.ts). Free sign-in for a guest still opens the dialog.
  const offerPro = isStoreBuild() ? undefined : openPlans

  // Scheduled activities are checked against Google when a token is already in memory.
  const scheduledEnabled = scheduled.enabled
  const refreshScheduled = useEffectEvent(() => void scheduled.refresh({ interactive: false }))
  useEffect(() => {
    if (scheduledEnabled) refreshScheduled()
  }, [scheduledEnabled])

  async function bookSlotOn(activity: Activity, rec: SlotRecommendation, dateStr: string) {
    // Shown until the result replaces it; the minute is only a safety net.
    status.flash(m.addingToCalendar, 60_000)
    // On another day than the one shown, the hours and the peak are that day's.
    const other =
      dateStr === activeDateStr ? null : weather.forecast.find(d => d.dateStr === dateStr)
    const day = other ? { hourly: other.hourly, peakUV: rec.peakUV } : { hourly, peakUV, peakHour }
    try {
      await scheduled.schedule({
        activity,
        dateStr,
        slot: rec,
        description: (
          await withMessages(['calendar', 'sunscreen'], () => import('@/lib/event-description'))
        ).buildEventDescription(rec, activity, { ...day, skinType: planning.skinType }),
        timeZone: weather.timezone,
      })
      status.flash(m.scheduledOnCalendar(activity.name, fmt.time(rec.start)))
    } catch (error) {
      status.flash(
        // A RecordCapError (lib/record-cap.ts), matched by name to keep it out of this bundle.
        error instanceof Error && error.name === 'RecordCapError'
          ? error.message
          : m.addToCalendarFailed,
      )
    }
  }

  /**
   * "Log it" on a finished activity: the log opens with it logged at the slot the plan
   * recommended for it today (ignoring "now", which has passed it).
   */
  function logActivity(activity: Activity, areas: readonly BodyArea[]) {
    const fullDay = planner?.planActivityDay(weather.today, activity, planning.skinType, {
      daylight,
    })
    const startHour =
      fullDay?.slot?.start ??
      fullDay?.windows[0]?.from ??
      Math.max(0, nowHour - activity.durationMins / 60)
    setVitaminDLog({
      activity: {
        id: activity.id,
        name: activity.name,
        startHour,
        durationMins: activity.durationMins,
        sunscreen: activity.sunscreen,
        areas,
      },
    })
  }
  const vitaminDLogOn = vitaminDLogEnabled()
  const onEditSkin =
    (RightNow || access.accessTier === 'anonymous') && openSettings
      ? () => openSettings('general')
      : undefined
  const briefsShownDay = briefing.briefing.date === activeDateStr

  // The scheduled event whose details are open; it closes when the event goes away.
  const openItem = openEventId
    ? (scheduled.items.find(item => item.eventId === openEventId) ?? null)
    : null

  if (!hourly.length) {
    return (
      <div className="card p-12 text-center">
        <p className="mb-2 text-[34px]">🌙</p>
        <p className="mb-1 text-[16px] font-semibold text-ink">{m.noUvDataTitle}</p>
        <p className="text-[14px] text-ink-3">{m.noUvDataBody(fmt.hour(6), fmt.hour(20))}</p>
      </div>
    )
  }

  return (
    <div className="dash-stack">
      {/* What someone shared to the installed app, above everything else. */}
      {shareId && (
        <SharedItem
          id={shareId}
          uid={user?.uid ?? null}
          prefs={prefs}
          pro={access.accessTier === 'paid'}
          onUpgrade={offerPro}
          onLink={setSharedLink}
          onClose={() => setShareId(null)}
        />
      )}

      <DayPicker
        access={access}
        onSelectDay={onSelectDay}
        onRefresh={onRefresh}
        onUpgrade={openPlans}
      />

      {status.message && (
        <div
          role="status"
          className="rounded-[10px] border-[0.5px] border-brand/20 bg-brand/8 px-[13px] py-[11px] text-[13px] text-ink-2"
        >
          {status.message}
        </div>
      )}

      {RightNow ? (
        <RightNow
          weather={weather}
          hourly={hourly}
          daylight={daylight}
          nowHour={isToday ? nowHour : null}
          dayLabel={dateLabel}
          peak={{ uv: peakUV, hour: peakHour }}
          sunDown={down}
          skinType={planning.skinType}
          person={planning.mostSensitive?.name}
          formatHour={fmt.hour}
          formatTime={fmt.time}
          onEditSkin={onEditSkin}
          moreHeading={briefing.heading}
        >
          <DailyBriefing view={briefing} onSignIn={openPlans} folded toldAbove={briefsShownDay} />
        </RightNow>
      ) : (
        <DailyBriefing view={briefing} onSignIn={openPlans} />
      )}

      {/* From 1024 px the conditions (left) and the activity plan (right) sit side by
          side; narrower, both columns stack in this order. */}
      <div className="dash-columns">
        <div className="dash-col">
          {showHero && (
            <HeroSlot
              plan={heroPlan}
              isToday={isToday}
              dateLabel={dateLabel}
              allElapsed={allElapsed}
              hoursInDark={dayPlans.length > 0 && dayPlans.every(p => p.hoursInDark)}
              weather={heroPlan ? [] : (dayPlans.find(p => p.weatherMoved)?.weather ?? [])}
              dayPhrase={dayPhrase(isToday, dateLabel)}
              next={nextSlot}
              laterDaysVisible={laterDaysVisible}
              onPlanTomorrow={openPlans}
              onMorningAlert={access.activityTier === 'paid' ? undefined : offerPro}
            />
          )}

          <UVCard
            hourly={hourly}
            readout={readout}
            currentHour={isToday ? weather.now.hour : -1}
            nowHour={isToday ? nowHour : null}
            focused={focused}
            sunDown={down}
            leadDays={shownDay?.leadDays ?? 0}
            onSelectHour={setFocusedHour}
            showSunPath={
              process.env.NEXT_PUBLIC_HIDE_SUNPATH !== '1' && prefs.showSunPath !== false
            }
            cloudToldAbove={!RightNow && !!briefing.briefing.cloud && briefsShownDay}
            compact={!!RightNow}
          />

          {/* While the sun is down the readout already says when UV returns, and the
              briefing gives the burn time at the coming peak: the estimates would only
              repeat "until 7am" twice more. With the UV now unknown there is nothing to
              estimate from, and "no burn risk" would be a guess. */}
          {!down && readout.currentUV !== null && (
            <ExposureMetrics
              burn={readout.burn}
              vitD={readout.vitD}
              isToday={isToday}
              skinType={planning.skinType}
              mostSensitive={planning.mostSensitive?.name}
              burnFrom={readout.burn === null ? fromHour(uv => uv >= 0.5) : null}
              vitDFrom={readout.vitD === null ? fromHour(uv => uv >= 1) : null}
              onEditSkin={onEditSkin}
              burnToldAbove={!!RightNow}
            />
          )}

          {/* The log stays reachable after dark, when the day's sessions are written down. */}
          {vitaminDLogOn && <VitaminDLogButton onOpen={() => setVitaminDLog({ activity: null })} />}

          {isToday && down?.phase !== 'after-sunset' && (
            <SunscreenTimer
              uid={user?.uid ?? null}
              tier={access.accessTier}
              today={weather.today}
              skinType={planning.skinType}
            />
          )}

          {/* Imported events: under the conditions from 1024 px; after the activities on
              narrower screens, where the columns stack. */}
          {user && (
            <div className="max-lg:order-1">
              <EventsSection
                uid={user.uid}
                prefs={prefs}
                weather={weather}
                displayTier={access.accessTier}
                onUpgrade={offerPro}
                sharedLink={sharedLink}
              />
            </div>
          )}
        </div>

        <div className="dash-col">
          <ActivitiesSection
            prefs={prefs}
            weather={weather}
            access={access}
            plans={dayPlans}
            hourly={hourly}
            isToday={isToday}
            dateStr={activeDateStr}
            dateLabel={dateLabel}
            nowHour={nowHour}
            busyByDate={busy}
            calendar={calendar}
            onBook={scheduled.enabled ? (a, r, d) => void bookSlotOn(a, r, d) : undefined}
            scheduledItems={scheduled.items}
            onOpenScheduled={item => setOpenEventId(item.eventId)}
            onUpgrade={openPlans}
            onPrefsUpdate={onPrefsUpdate}
            onLogActivity={vitaminDLogOn && isToday ? logActivity : undefined}
          />
        </div>
      </div>

      {vitaminDLog && (
        <VitaminDLog
          owner={user?.uid ?? null}
          today={weather.now.date}
          nowHour={nowHour}
          hourly={weather.today}
          skinType={prefs.skinType}
          logActivity={vitaminDLog.activity}
          onClose={() => setVitaminDLog(null)}
        />
      )}

      {openItem && (
        <ScheduledDetails
          key={openItem.eventId}
          item={openItem}
          prefs={prefs}
          weather={weather}
          nowHour={nowHour}
          onClose={() => setOpenEventId(null)}
          onDone={message => status.flash(message)}
        />
      )}

      {/* The one caveat on the dashboard (the metric tooltips carry their own), with who
          should ask a health professional (docs/LEGAL_REVIEW.md). */}
      <p className="mx-0.5 text-[11px] leading-normal text-ink-3 max-lg:order-2">
        {m.disclaimer} {app.healthQualifier}
      </p>

      {showPricing && (
        <PricingModal
          user={user}
          email={user?.email ?? prefs.upgradeInterest?.email}
          alreadyWaitlisted={!!prefs.upgradeInterest}
          onJoinWaitlist={
            user
              ? email =>
                  onPrefsUpdate({
                    ...prefs,
                    upgradeInterest: {
                      email: email || undefined,
                      createdAt: new Date().toISOString(),
                    },
                  })
              : undefined
          }
          onClose={() => setShowPricing(false)}
        />
      )}
    </div>
  )
}
