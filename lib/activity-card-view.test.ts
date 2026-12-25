import { describe, expect, it } from 'vitest'
import {
  closingPeriod,
  activityBadge,
  bestWindowLabel,
  eventForSlot,
  matchTone,
  windowsPassedNote,
} from './activity-card-view'

const slot = { start: 16, end: 18 } as never

describe('activityBadge', () => {
  it('describes the recommendation, never a passed window', () => {
    expect(activityBadge({ startsNow: true, slot, elapsed: false }, true)).toEqual({
      status: 'safe',
      label: 'Now',
    })
    expect(activityBadge({ startsNow: false, slot, elapsed: false }, true).label).toBe('Later')
    expect(activityBadge({ startsNow: false, slot, elapsed: false }, false).label).toBe('Available')
    expect(activityBadge({ startsNow: false, slot: null, elapsed: true }, true)).toEqual({
      status: 'done',
      label: 'Done for today',
    })
    expect(activityBadge({ startsNow: false, slot: null, elapsed: false }, true).label).toBe(
      'No match',
    )
  })
})

describe('bestWindowLabel', () => {
  const time = (h: number) => `${h}:00`
  it('shows the range, why there is none, or nothing once the day is done', () => {
    const win = { from: 16, to: 18 } as never
    expect(bestWindowLabel({ bestWindow: win, elapsed: false }, true, time)).toBe('16:00–18:00')
    expect(bestWindowLabel({ bestWindow: null, elapsed: true }, true, time)).toBeNull()
    expect(bestWindowLabel({ bestWindow: null, elapsed: false }, true, time)).toBe('None today')
    expect(bestWindowLabel({ bestWindow: null, elapsed: false }, false, time)).toBe('None')
  })
})

describe('windowsPassedNote', () => {
  const time = (h: number) => `${h}am`
  const slot = { start: 6, end: 7 } as never

  it('names the next slot the plan can see', () => {
    expect(windowsPassedNote({ label: 'Tomorrow', slot }, true, time)).toBe(
      'Next slot: tomorrow at 6am.',
    )
    expect(windowsPassedNote({ label: 'Wed, Jun 17', slot }, true, time)).toContain(
      'on Wed, Jun 17 at 6am',
    )
  })

  it('offers sign-in on the guest plan instead of pointing at hidden days', () => {
    const note = windowsPassedNote(null, false, time)
    expect(note).toBe('Sign in free to plan tomorrow.')
    expect(note).not.toMatch(/best day|below/i)
  })

  it('says so when no later visible day has a slot', () => {
    expect(windowsPassedNote(null, true, time)).toBe(
      'No later forecast day has a lower-UV slot for it.',
    )
  })

  it('never repeats that today is over, which the badge says', () => {
    for (const note of [
      windowsPassedNote({ label: 'Tomorrow', slot }, true, time),
      windowsPassedNote(null, false, time),
      windowsPassedNote(null, true, time),
    ])
      expect(note).not.toMatch(/today|passed/i)
  })
})

describe('matchTone', () => {
  it('turns green at 60% and amber at 30%', () => {
    expect([0, 29, 30, 59, 60, 100].map(matchTone)).toEqual([
      'danger',
      'danger',
      'warning',
      'warning',
      'success',
      'success',
    ])
  })
})

describe('eventForSlot', () => {
  it('finds the scheduled event that overlaps the slot, if any', () => {
    const rec = { start: 16, end: 18 }
    const morning = { span: { from: 7, to: 9 } }
    const after = { span: { from: 18, to: 19 } }
    const moved = { span: { from: 17.5, to: 19 } }
    expect(eventForSlot(null, [{ span: { from: 16, to: 18 } }])).toBeUndefined()
    expect(eventForSlot(rec, [])).toBeUndefined()
    expect(eventForSlot(rec, [morning, after])).toBeUndefined()
    expect(eventForSlot(rec, [morning, moved])).toBe(moved)
  })
})

describe('closingPeriod', () => {
  it('closes a sentence once, also after a Spanish time ("entre las 6 p.m. y las 7:15 p.m.")', () => {
    expect(closingPeriod('7:15pm')).toBe('.')
    expect(closingPeriod('7:15\u00a0p.m.')).toBe('')
    expect(
      `Podrías empezar cuando quieras entre las 6 p.m. y las 7:15\u00a0p.m.${closingPeriod('7:15\u00a0p.m.')}`,
    ).not.toMatch(/\.\.$/)
  })
})
