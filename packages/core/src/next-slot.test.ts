import { describe, expect, it } from 'vitest'
import {
  actionableWindows,
  eventFit,
  lowestUVWindow,
  needsClouds,
  nowHourOf,
  planActivityDay,
  slotInWindow,
  soonestPlan,
  windowFit,
} from './next-slot'
import type { HourlyForecast, SafeActivityWindow } from './forecast-days'
import type { Activity } from './prefs'

/** A 6am-8pm day: low UV in the morning and evening, high at midday. */
function day(uvByHour: (h: number) => number = h => (h <= 10 || h >= 17 ? 2 : 9)) {
  const hourly: HourlyForecast[] = []
  for (let h = 6; h <= 20; h++)
    hourly.push({ hour: h, uv: uvByHour(h), tempC: 21, condition: 'Clear' })
  return hourly
}

const run: Activity = {
  id: 'run',
  name: 'Running',
  icon: '🏃',
  durationMins: 60,
  maxUV: 4,
  sunscreen: false,
}

const win = (from: number, to: number, label: SafeActivityWindow['label']): SafeActivityWindow => ({
  from,
  to,
  label,
  peakUV: 2,
  avgUV: 2,
})

describe('nowHourOf', () => {
  it('returns fractional hours rounded up to five minutes', () => {
    expect(nowHourOf({ hour: 10, minute: 30 })).toBe(10.5)
    expect(nowHourOf({ hour: 10, minute: 31 })).toBeCloseTo(10 + 35 / 60)
    expect(nowHourOf({ hour: 7, minute: 0 })).toBe(7)
  })
})

describe('actionableWindows', () => {
  const hourly = day()

  it('keeps whole windows on other days', () => {
    const windows = [win(6, 11, 'Morning'), win(17, 20, 'Evening')]
    expect(actionableWindows(windows, hourly, 60)).toEqual(windows)
  })

  it('drops windows that have already ended', () => {
    const result = actionableWindows(
      [win(6, 10, 'Morning'), win(17, 20, 'Evening')],
      hourly,
      60,
      12,
    )
    expect(result.map(w => [w.from, w.to])).toEqual([[17, 20]])
  })

  it('trims a window that is under way to start now, recomputing its stats', () => {
    const [trimmed] = actionableWindows(
      [win(6, 11, 'All day')],
      day(h => h),
      30,
      9.5,
    )
    expect(trimmed).toEqual({ from: 9.5, to: 11, label: 'Morning', peakUV: 10, avgUV: 9.5 })
  })

  it('drops a trimmed window that no longer fits the activity', () => {
    expect(actionableWindows([win(6, 12, 'Morning')], hourly, 120, 10.5)).toEqual([])
  })

  // The engine (@solara/core findWindows) ends windows at the last hourly
  // sample, so the plan ends there without a second clip here.
  it('ends windows at the last hour the strip shows', () => {
    const plan = planActivityDay(hourly, run, 'fair')
    expect(plan.windows.at(-1)).toMatchObject({ from: 17, to: 20 })
    const lastHourOnly = planActivityDay(
      day(h => (h === 20 ? 2 : 9)),
      { ...run, durationMins: 30 },
      'fair',
    )
    expect(lastHourOnly.windows).toEqual([])
  })

  it('returns nothing for an empty day', () => {
    expect(planActivityDay([], run, 'fair').windows).toEqual([])
  })
})

describe('lowestUVWindow', () => {
  it('prefers lower average UV, then the longer window', () => {
    const a = { ...win(6, 8, 'Morning'), avgUV: 1 }
    const b = { ...win(17, 20, 'Evening'), avgUV: 1 }
    const c = { ...win(9, 10, 'Morning'), avgUV: 0.5 }
    expect(lowestUVWindow([a, b])).toBe(b)
    expect(lowestUVWindow([a, b, c])).toBe(c)
    expect(lowestUVWindow([])).toBeNull()
  })
})

describe('planActivityDay', () => {
  it('recommends a slot that starts now when the current window still fits', () => {
    const plan = planActivityDay(day(), run, 'fair', { nowHour: 9.5 })
    expect(plan.slot).toMatchObject({ start: 9.5, end: 10.5 })
    expect(plan.startsNow).toBe(true)
    expect(plan.elapsed).toBe(false)
  })

  it('skips past an elapsed window to the next one', () => {
    const plan = planActivityDay(day(), run, 'fair', { nowHour: 10.5 })
    expect(plan.windows.map(w => [w.from, w.to])).toEqual([[17, 20]])
    expect(plan.slot).toMatchObject({ start: 17, end: 18 })
    expect(plan.startsNow).toBe(false)
  })

  it('flags a day whose matching windows have all passed', () => {
    const plan = planActivityDay(
      day(h => (h <= 9 ? 2 : 9)),
      run,
      'fair',
      { nowHour: 12 },
    )
    expect(plan.slot).toBeNull()
    expect(plan.windows).toEqual([])
    expect(plan.elapsed).toBe(true)
  })

  it('schedules around calendar busy blocks', () => {
    const plan = planActivityDay(day(), run, 'fair', { busy: [{ start: 6, end: 9.5 }] })
    expect(plan.slot).toMatchObject({ start: 9.5, end: 10.5 })
  })

  it('reports no match without calling it elapsed', () => {
    const plan = planActivityDay(
      day(() => 9),
      run,
      'fair',
      { nowHour: 8 },
    )
    expect(plan.slot).toBeNull()
    expect(plan.elapsed).toBe(false)
  })
})

// ROADMAP item 56: whether the activity fits the burn time in its slot, and where it fits
// when it is too long even with sunscreen.
describe('planActivityDay and the burn-time fit', () => {
  it('judges the slot at the highest UV the skin gets in it, for the plan skin type', () => {
    // 6am-7am at UV 2: medium skin burns in 125 min (an hour is within two thirds), very fair
    // in 50 (125 with sunscreen).
    expect(planActivityDay(day(), run, 'medium').fit).toMatchObject({ verdict: 'fits', uv: 2 })
    expect(planActivityDay(day(), run, 'very-fair').fit).toMatchObject({
      verdict: 'sunscreen',
      uv: 2,
      spf: 30,
      reapplyMins: null,
    })
    expect(planActivityDay(day(), run, 'very-fair').fitMove).toBeNull()
  })

  it('names the first stretch where an activity too long for its slot fits', () => {
    // UV 4 in the morning, 1 in the evening: 90 min at UV 4 is too long for very fair skin
    // even with sunscreen (63 min); from 5pm, at UV 1, it fits with sunscreen.
    const morningHigh = day(h => (h <= 10 ? 4 : h >= 17 ? 1 : 9))
    const plan = planActivityDay(morningHigh, { ...run, durationMins: 90 }, 'very-fair')
    expect(plan.slot).toMatchObject({ start: 6, end: 7.5 })
    expect(plan.fit).toMatchObject({ verdict: 'too-long', uv: 4, protectedMins: 63 })
    expect(plan.fitMove).toEqual({ from: 17, to: 18.5 })
  })

  it('offers no move when no stretch of the day fits', () => {
    const plan = planActivityDay(
      day(() => 4),
      { ...run, durationMins: 90 },
      'very-fair',
    )
    expect(plan.fit?.verdict).toBe('too-long')
    expect(plan.fitMove).toBeNull()
  })

  it('judges the best window without a slot, and nothing without a window', () => {
    // The calendar is full all day: no slot, but the morning window still fits unprotected.
    const busy = planActivityDay(day(), run, 'medium', { busy: [{ start: 0, end: 24 }] })
    expect(busy.slot).toBeNull()
    expect(busy.fit).toMatchObject({ verdict: 'fits', uv: 2 })
    const passed = planActivityDay(
      day(h => (h <= 9 ? 2 : 9)),
      run,
      'fair',
      { nowHour: 12 },
    )
    expect(passed.fit).toBeNull()
    expect(passed.fitMove).toBeNull()
  })

  // For very fair skin, an hour is too long at UV 4 even with sunscreen and fits at UV 2 with
  // it. The windows are 6-11am, too long from 9, and 5-8pm, too long until 6.
  const mixed = day(h => (h <= 8 ? 2 : h <= 10 ? 4 : h < 17 ? 9 : h === 17 ? 4 : 1))
  const planMixed = (change: Partial<Activity> = {}, busy: { start: number; end: number }[] = []) =>
    planActivityDay(mixed, { ...run, ...change }, 'very-fair', { busy })

  it('gives the slot its fit, for wherever the slot goes', () => {
    const plan = planMixed({ timePreference: 'sunniest' })
    expect(plan.slot).toMatchObject({ start: 9, end: 10, fit: { verdict: 'too-long', uv: 4 } })
    expect(plan.slot).toMatchObject({ fit: plan.fit, fitMove: { from: 6, to: 7 } })
    expect(planMixed().slot).toMatchObject({ start: 6, fit: { verdict: 'sunscreen' } })
    expect(planMixed().slot?.fitMove).toBeNull()
  })

  it('offers only the starts at which the activity is not too long', () => {
    // Free until 11am, but an hour that touches 9am is too long: start by 8.
    expect(planMixed().slot).toMatchObject({ start: 6, earliestStart: 6, latestStart: 8 })
    // Free from 5pm, but too long until 6.
    expect(planMixed({ timePreference: 'latest' }).slot).toMatchObject({
      start: 19,
      earliestStart: 18,
      latestStart: 19,
    })
    // Too long at its own start: no other start is offered beside it.
    expect(planMixed({ timePreference: 'sunniest' }).slot).toMatchObject({
      start: 9,
      earliestStart: 9,
      latestStart: 9,
    })
    // Skin that is fine at UV 4 keeps the whole window.
    expect(planActivityDay(mixed, run, 'medium').slot).toMatchObject({
      earliestStart: 6,
      latestStart: 10,
    })
  })

  it('offers one start, not a range, when the time that fits is exactly as long as the activity', () => {
    // 6:20am plus 40 minutes, and too long from 7am on.
    const early = planActivityDay(
      day(h => (h === 6 ? 1 : 5)),
      { ...run, durationMins: 40, maxUV: 6 },
      'very-fair',
      { nowHour: 6 + 20 / 60 },
    )
    expect(early.slot).toMatchObject({ fit: { verdict: 'fits' } })
    expect(early.slot?.latestStart).toBe(early.slot?.earliestStart)
    // A gap in the calendar from 5am to 9:05am, for 4 h 5 min: 9:05 - 4:05 is a hair after 5.
    const gap = planActivityDay(
      [5, 6, 7, 8, 9, 10].map(hour => ({ hour, uv: 0, tempC: 21, condition: 'Clear' })),
      { ...run, durationMins: 245 },
      'medium',
      { busy: [{ start: 9 + 5 / 60, end: 24 }] },
    )
    expect(gap.slot?.start).toBe(5)
    expect(gap.slot?.latestStart).toBe(gap.slot?.earliestStart)
  })

  it('moves a too-long activity only to time the calendar has free', () => {
    const sunniest = { timePreference: 'sunniest' } as const
    expect(planMixed(sunniest, [{ start: 6, end: 8 }]).fitMove).toEqual({ from: 8, to: 9 })
    expect(planMixed(sunniest, [{ start: 6, end: 9 }]).fitMove).toEqual({ from: 18, to: 19 })
    expect(
      planMixed(sunniest, [
        { start: 6, end: 9 },
        { start: 18.5, end: 24 },
      ]).fitMove,
    ).toBeNull()
  })

  it("moves it within the slot's own window first, which has not passed when the day comes", () => {
    // UV 4 again from 7pm, where "latest" puts it: 5pm fits, as 6am does.
    const lateSun = day(h => (h <= 8 ? 2 : h < 17 ? 9 : h >= 19 ? 4 : 1))
    const late = { ...run, timePreference: 'latest' as const }
    const plan = planActivityDay(lateSun, late, 'very-fair')
    expect(plan.slot).toMatchObject({ start: 19, fit: { verdict: 'too-long' } })
    expect(plan.fitMove).toEqual({ from: 17, to: 18 })
    // Nothing free there: the day's other window.
    const busy = [{ start: 17, end: 19 }]
    expect(planActivityDay(lateSun, late, 'very-fair', { busy }).fitMove).toEqual({
      from: 6,
      to: 7,
    })
  })

  /** The morning (6-11am) and evening (5-8pm) windows of a plan for `mixed`. */
  function bothWindows(plan: ReturnType<typeof planMixed>) {
    const [morning, evening] = plan.windows
    if (!morning || !evening) throw new Error('two windows expected')
    return { morning, evening }
  }

  it('judges a whole window by its highest UV: too long as soon as one start in it is', () => {
    const plan = planMixed()
    const { morning, evening } = bothWindows(plan)
    expect(windowFit(plan, morning)).toMatchObject({
      fit: { verdict: 'too-long', uv: 4 },
      fitMove: { from: 6, to: 7 },
    })
    expect(windowFit(plan, evening).fitMove).toEqual({ from: 18, to: 19 })
    // Medium skin is fine at UV 4 anywhere in it.
    const medium = planActivityDay(mixed, run, 'medium')
    expect(windowFit(medium, bothWindows(medium).morning).fit.verdict).not.toBe('too-long')
  })

  it("puts the activity in a window where its time preference says, with that slot's fit", () => {
    const slotIn = (part: 'morning' | 'evening', change: Partial<Activity> = {}) => {
      const plan = planMixed(change)
      return slotInWindow(plan, bothWindows(plan)[part])
    }
    expect(slotIn('morning')).toMatchObject({ start: 6, fit: { verdict: 'sunscreen' } })
    expect(slotIn('evening')).toMatchObject({
      start: 17,
      earliestStart: 17,
      latestStart: 17,
      fit: { verdict: 'too-long' },
      fitMove: { from: 18, to: 19 },
    })
    expect(slotIn('evening', { timePreference: 'latest' })).toMatchObject({
      start: 19,
      fit: { verdict: 'fits' },
    })
    // The sunniest hour in the window, not its start.
    expect(slotIn('morning', { timePreference: 'sunniest' })).toMatchObject({
      start: 9,
      fit: { verdict: 'too-long', uv: 4 },
      fitMove: { from: 6, to: 7 },
    })
  })

  it('judges a calendar event at its own time and for its own length, until it is over', () => {
    const plan = planMixed()
    expect(plan.fit?.verdict).toBe('sunscreen')
    // Moved from 6am to 8:30am, the hour reaches UV 4.
    expect(eventFit(plan, { from: 8.5, to: 9.5 })).toMatchObject({
      fit: { verdict: 'too-long', uv: 4 },
      fitMove: { from: 6, to: 7 },
    })
    // Cut to 20 minutes, it fits there with sunscreen; stretched to 3 hours, it fits nowhere.
    expect(eventFit(plan, { from: 9, to: 9 + 20 / 60 })?.fit.verdict).toBe('sunscreen')
    expect(eventFit(plan, { from: 6, to: 9 })).toMatchObject({
      fit: { verdict: 'too-long', uv: 2 },
      fitMove: null,
    })
    // On a connected calendar the event is busy time itself: still free for its own move,
    // here and for another start it could move to.
    const event = { from: 6.5, to: 8 }
    const connected = planActivityDay(mixed, { ...run, durationMins: 90 }, 'fair', {
      busy: [{ start: 6.5, end: 8 }],
    })
    expect(eventFit(connected, event)).toMatchObject({ fitMove: null })
    expect(eventFit(connected, event, { from: 8.5, to: 10 })).toMatchObject({
      fit: { verdict: 'too-long' },
      fitMove: { from: 6, to: 7.5 },
    })
    const today = planActivityDay(mixed, run, 'very-fair', { nowHour: 10 })
    expect(eventFit(today, { from: 9, to: 10 })).toBeNull()
    expect(eventFit(today, { from: 9.5, to: 10.5 })?.fit.verdict).toBe('too-long')
  })
})

describe('planActivityDay in daylight', () => {
  // Sunrise 7:09am and sunset 6:04pm (Los Angeles in late October): daylightHours.
  const daylight = { from: 7 + 10 / 60, to: 18 }

  it('starts no slot before sunrise, though UV 0 counts as low', () => {
    const plan = planActivityDay(day(), run, 'fair', { nowHour: 6 + 40 / 60, daylight })
    expect(plan.slot?.start).toBeCloseTo(7 + 10 / 60)
    expect(plan.startsNow).toBe(false)
    expect(plan.windows.map(w => [w.from, w.to])).toEqual([
      [7 + 10 / 60, 11],
      [17, 18],
    ])
  })

  it('ends every slot by sunset, and drops one too short to fit before it', () => {
    const at5 = planActivityDay(day(), run, 'fair', { nowHour: 17, daylight })
    expect(at5.slot).toMatchObject({ start: 17, end: 18 })
    // 5:20pm: 40 minutes of daylight left for a 60-minute run.
    const at520 = planActivityDay(day(), run, 'fair', { nowHour: 17 + 20 / 60, daylight })
    expect(at520.slot).toBeNull()
    expect(at520.elapsed).toBe(true)
  })

  it('counts only daylight hours in the share of the day that fits', () => {
    // 6am-8pm has 15 hours, 9 of them low; the 11 daylight hours (7am-5pm) have 5.
    expect(planActivityDay(day(), run, 'fair').pctDaySafe).toBe(60)
    expect(planActivityDay(day(), run, 'fair', { daylight }).pctDaySafe).toBe(45)
  })

  it('says when preferred hours are all in the dark', () => {
    const early = { ...run, preferredHours: { from: 5, to: 7 } }
    const plan = planActivityDay(day(), early, 'fair', { daylight })
    expect(plan.slot).toBeNull()
    expect(plan.hoursInDark).toBe(true)
    expect(planActivityDay(day(), early, 'fair').hoursInDark).toBe(false)
    expect(planActivityDay(day(), run, 'fair', { daylight }).hoursInDark).toBe(false)
  })

  it('offers nothing in the polar night', () => {
    const plan = planActivityDay(day(), run, 'fair', { daylight: { from: 0, to: 0 } })
    expect(plan.windows).toEqual([])
    expect(plan.slot).toBeNull()
  })
})

describe('soonestPlan', () => {
  it('picks the plan whose slot starts first, keeping list order on ties', () => {
    const hourly = day()
    const late = planActivityDay(hourly, { ...run, id: 'late', timePreference: 'latest' }, 'fair')
    const early = planActivityDay(hourly, { ...run, id: 'early' }, 'fair')
    const twin = planActivityDay(hourly, { ...run, id: 'twin' }, 'fair')
    const none = planActivityDay(hourly, { ...run, id: 'none', maxUV: 1 }, 'fair')
    expect(soonestPlan([none, late, early, twin])?.activity.id).toBe('early')
    expect(soonestPlan([none])).toBeNull()
  })
})

describe('needsClouds', () => {
  const hours = [6, 7, 8, 9].map(hour => ({
    hour,
    uv: 3.5,
    clearSkyUV: hour < 8 ? 3.8 : 6,
    tempC: 18,
    condition: 'Cloudy',
  }))
  const walk = { id: 'w', name: 'Walk', icon: '🚶', durationMins: 60, maxUV: 4, sunscreen: false }

  it('marks a cloud-sensitive window that a clear sky would put over the limit', () => {
    const plan = planActivityDay(hours, { ...walk, cloudSensitive: true }, 'fair')
    expect(plan.windows.map(w => [w.from, w.to])).toEqual([[6, 9]])
    expect(plan.cloudDependent).toEqual([true])
    expect(needsClouds({ from: 6, to: 8 }, hours, { ...walk, cloudSensitive: true })).toBe(false)
  })

  it('never marks an activity that plans for a clear sky', () => {
    const plan = planActivityDay(hours, walk, 'fair')
    expect(plan.windows.map(w => [w.from, w.to])).toEqual([[6, 8]])
    expect(plan.cloudDependent).toEqual([false])
  })
})

describe('planActivityDay with rain and heat', () => {
  const walk: Activity = {
    id: 'walk',
    name: 'Walking',
    icon: '🚶',
    durationMins: 60,
    maxUV: 4,
    sunscreen: false,
  }
  /** Low UV before 10 and from 15; high at midday. `weather` sets each hour's rain and heat. */
  function weatherDay(weather: (h: number) => Partial<HourlyForecast>) {
    return day(h => (h >= 10 && h < 15 ? 8 : 2)).map(h => ({
      ...h,
      rainChance: 5,
      feelsC: 20,
      ...weather(h.hour),
    }))
  }
  const rainyAfternoon = weatherDay(h => (h >= 15 && h < 19 ? { rainChance: 80 } : {}))

  // The gap this closes: the afternoon's low UV was recommended though rain was likely.
  it('moves the slot past a rainy afternoon and says why', () => {
    const plan = planActivityDay(rainyAfternoon, walk, 'fair', { nowHour: 12 })
    expect(plan.slot).toMatchObject({ start: 19, end: 20 })
    expect(plan.windows.map(w => [w.from, w.to])).toEqual([[19, 20]])
    expect(plan.weather).toEqual([{ kind: 'rain', from: 15, to: 19 }])
    expect(plan.weatherMoved).toBe(true)
  })

  it('takes the slot away when rain covers every lower-UV hour', () => {
    const wet = weatherDay(h => (h >= 15 ? { rainChance: 70 } : {}))
    const plan = planActivityDay(wet, walk, 'fair', { nowHour: 12 })
    expect(plan.slot).toBeNull()
    expect(plan.weather).toEqual([{ kind: 'rain', from: 15, to: 20 }])
    expect(plan.weatherMoved).toBe(true)
  })

  it('mentions rain that does not move the slot, without calling it moved', () => {
    const plan = planActivityDay(rainyAfternoon, walk, 'fair')
    expect(plan.slot).toMatchObject({ start: 6, end: 7 })
    expect(plan.weather).toEqual([{ kind: 'rain', from: 15, to: 19 }])
    expect(plan.weatherMoved).toBe(false)
  })

  it('says nothing about rain in hours the UV already rules out', () => {
    const middayRain = weatherDay(h => (h >= 11 && h < 14 ? { rainChance: 90 } : {}))
    const plan = planActivityDay(middayRain, walk, 'fair')
    expect(plan.weather).toEqual([])
    expect(plan.weatherMoved).toBe(false)
  })

  it('skips hours that feel too hot for a run but not for a walk', () => {
    const hot = weatherDay(h => (h >= 15 && h < 18 ? { feelsC: 35 } : {}))
    const runPlan = planActivityDay(hot, { ...walk, id: 'run' }, 'fair', { nowHour: 12 })
    expect(runPlan.slot).toMatchObject({ start: 18 })
    expect(runPlan.weather).toEqual([{ kind: 'heat', from: 15, to: 18, feelsC: 35 }])
    const walkPlan = planActivityDay(hot, walk, 'fair', { nowHour: 12 })
    expect(walkPlan.slot).toMatchObject({ start: 15 })
    expect(walkPlan.weather).toEqual([])
  })

  it("follows the activity's own settings", () => {
    const plan = planActivityDay(rainyAfternoon, { ...walk, avoidRain: false }, 'fair', {
      nowHour: 12,
    })
    expect(plan.slot).toMatchObject({ start: 15 })
    expect(plan.weather).toEqual([])
    const hot = weatherDay(h => (h >= 15 ? { feelsC: 27 } : {}))
    expect(
      planActivityDay(hot, { ...walk, maxFeelsLikeC: 26 }, 'fair', { nowHour: 12 }).slot,
    ).toBeNull()
  })

  it('counts skipped hours out of the share of daylight that fits', () => {
    const dry = planActivityDay(
      weatherDay(() => ({})),
      walk,
      'fair',
    )
    const wet = planActivityDay(rainyAfternoon, walk, 'fair')
    expect(wet.pctDaySafe).toBeLessThan(dry.pctDaySafe)
  })

  it('plans on UV alone with a forecast cached before rain and heat were fetched', () => {
    const plan = planActivityDay(
      day(h => (h >= 10 && h < 15 ? 8 : 2)),
      walk,
      'fair',
      {
        nowHour: 12,
      },
    )
    expect(plan.slot).toMatchObject({ start: 15 })
    expect(plan.weather).toEqual([])
  })
})
