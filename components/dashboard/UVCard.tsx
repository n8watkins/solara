import { Fragment } from 'react'
import { formatDuration } from '@solara/core/duration'
import { cloudEffect, forecastConfidence } from '@solara/core'
import type { HourlyForecast } from '@/lib/types'
import { dayHourText, uvNumberTone, type SunDown, type UVReadout } from '@/lib/dashboard-view'
import { formatUV, uvLabel } from '@/lib/weather'
import { useUnits } from '@/lib/use-units'
import SunArc from '../SunArc'
import Tooltip from '../Tooltip'
import UVTimeline from '../UVTimeline'
import { ForecastNotes } from '../deferred'
import { UV_NUMBER_TEXT } from './uv-classes'
import m from '@/messages/dashboard'
import { weatherConditionText } from '@solara/core/forecast'

/**
 * "UV by hour": the focused hour's readout above the sun path and the hourly
 * strip, which share one focus so a tap or scrub on either moves both.
 */
export default function UVCard({
  hourly,
  readout,
  currentHour,
  nowHour,
  focused,
  sunDown,
  leadDays,
  onSelectHour,
  showSunPath,
  cloudToldAbove = false,
  compact = false,
}: {
  hourly: HourlyForecast[]
  readout: UVReadout
  /** The current whole hour on today; -1 on another day. */
  currentHour: number
  /** Fractional "now" for the sun marker on today; null on another day. */
  nowHour: number | null
  focused: HourlyForecast | null
  /** Today before sunrise or after sunset; null in daylight and on other days. */
  sunDown: SunDown | null
  /** How far ahead the shown day was forecast (DayWeather.leadDays), for the confidence. */
  leadDays: number
  onSelectHour: (h: HourlyForecast) => void
  showSunPath: boolean
  /** The briefing above already says what the clouds take off this day: say it once. */
  cloudToldAbove?: boolean
  /** The dashboard's first card already gives the UV now (design preview): one plain line. */
  compact?: boolean
}) {
  const fmt = useUnits()
  const { headUV, headTemp, headCond, headSuffix, headBurn, headRain } = readout
  // Likely rain is the condition that matters, and keeps the line short at 320 px.
  const conditions =
    headRain === null
      ? (headCond && weatherConditionText(headCond)) || null
      : m.rainChance(headRain)
  const cloud = cloudToldAbove ? null : cloudEffect(hourly)
  const confidence = forecastConfidence(leadDays)
  return (
    <div className="card">
      <div className="mb-3 text-[16px] font-[650] text-ink">
        <Tooltip text={m.uvByHourHelp}>
          <h2>{m.uvByHour}</h2>
        </Tooltip>
      </div>

      {/* The one readout for the focused hour. It sits above the arc and strip so a
          finger scrubbing below never covers it, and keeps a fixed two-row layout:
          a long label ("Very high") never moves the temperature or changes the
          card's height as the focus moves. */}
      <div data-testid="uv-readout" className="mb-3.5">
        {compact ? (
          <DetailLine
            parts={[
              sunDown && !focused
                ? null
                : headUV === null
                  ? m.noData
                  : `${m.uvValue(formatUV(headUV))} ${uvLabel(headUV)}${headSuffix}`,
              headTemp === undefined ? null : fmt.temp(headTemp),
              conditions,
            ]}
          />
        ) : sunDown && !focused ? (
          <>
            <p className="flex min-h-10 items-center text-[28px] leading-none font-bold text-ink-2">
              {sunDown.phase === 'after-sunset' ? m.sunIsDown : m.beforeSunrise}
            </p>
            <DetailLine
              parts={[
                sunDown.uvReturns
                  ? m.uvReturnsAbout(dayHourText(sunDown.uvReturns, fmt.hour))
                  : headUV === null
                    ? null
                    : m.uvValue(formatUV(headUV)),
                headTemp === undefined ? null : fmt.temp(headTemp),
                conditions,
              ]}
            />
          </>
        ) : (
          <>
            <div className="flex min-h-10 items-baseline gap-2.5">
              <span
                className={`shrink-0 text-[40px] leading-none font-bold ${UV_NUMBER_TEXT[uvNumberTone(headUV ?? 0)]}`}
              >
                {headUV === null ? '--' : formatUV(headUV)}
              </span>
              <span className="min-w-0 text-[14px] leading-[1.2] font-semibold text-ink-2">
                {headUV === null ? m.noData : uvLabel(headUV)}
                <span className="font-medium text-ink-3">{headSuffix}</span>
              </span>
            </div>
            <DetailLine
              parts={[
                headTemp === undefined ? null : fmt.temp(headTemp),
                conditions,
                headBurn ? m.burnAbout(formatDuration(headBurn)) : null,
              ]}
            />
          </>
        )}
      </div>

      {/* The sun path renders inside the strip's scroller so each hour on the arc
          sits exactly above its bar at every width, and scrolls with it on phones. */}
      <UVTimeline
        hourly={hourly}
        currentHour={currentHour}
        nowUV={readout.liveUV}
        focused={focused}
        onSelectHour={onSelectHour}
        restAtStart={sunDown?.phase === 'after-sunset'}
        above={
          showSunPath ? (
            <SunArc
              hourly={hourly}
              nowHour={nowHour}
              focused={focused}
              onSelectHour={onSelectHour}
              sunDown={sunDown?.phase ?? null}
            />
          ) : null
        }
      />
      {/* Only on a cloudy or far-off day; the wording loads with it (deferred.tsx). */}
      {(cloud || confidence !== 'high') && <ForecastNotes cloud={cloud} confidence={confidence} />}
    </div>
  )
}

/**
 * The readout's second line ("66°F · Clear · burn ~40m"). Each part stays whole and a line
 * can break only after a dot, like the hero's detail line, so a narrow phone wraps it
 * instead of cutting the weather off ("UV returns about 9am tomorrow · 66°...", REVIEW7
 * L7.1).
 */
function DetailLine({ parts }: { parts: (string | null)[] }) {
  return (
    <p
      data-testid="uv-readout-detail"
      className="mt-1.5 min-h-[18px] text-[13.5px] leading-[1.3] text-ink-3"
    >
      {parts
        .filter((part): part is string => !!part)
        .map((part, i) => (
          <Fragment key={i}>
            {i > 0 && '\u00a0· '}
            <span className="whitespace-nowrap">{part}</span>
          </Fragment>
        ))}
    </p>
  )
}
