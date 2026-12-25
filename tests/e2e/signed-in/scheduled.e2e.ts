import { HARNESS_TIMEZONE } from '../../harness/clock'
import type { FakeEvent, FakeGoogleCalendar } from './fake-google-calendar'
import { accountMenu, expect, HIKING, openDashboard, preparePage, RUNNING, test } from './fixtures'
import type { Account, Emulators, Page } from './fixtures'

// Scheduled activities end to end: the real app on the emulators (Auth, Firestore with
// the real rules), with Google Identity Services and the Calendar API answered by an
// in-test fake that records every call (fake-google-calendar.ts).

const EVENTS_PATH = '/calendar/v3/calendars/primary/events'

/** Every events read Solara makes asks Google for Solara's own events only. */
function expectOnlyOwnEventsRead(calendar: FakeGoogleCalendar) {
  const lists = calendar.calls.filter(c => c.method === 'GET' && c.path === EVENTS_PATH)
  for (const call of lists) expect(call.query.privateExtendedProperty).toBe('solara=1')
  const known = new Set(calendar.solaraEvents().map(e => e.id))
  for (const call of calendar.calls.filter(c => c.path.startsWith(`${EVENTS_PATH}/`))) {
    expect(known.has(decodeURIComponent(call.path.split('/').pop()!))).toBe(true)
  }
}

async function openCalendar(page: Page) {
  await page.getByRole('button', { name: 'Calendar', exact: true }).click()
  await expect(page.getByRole('main').getByRole('group', { name: 'Hours shown' })).toBeVisible()
  return page.getByRole('main')
}

/** Adds today's 6pm-8pm running window to Google Calendar from the calendar view. */
async function scheduleRunningToday(page: Page) {
  const main = await openCalendar(page)
  await main.getByRole('button', { name: 'Running, Today, 6pm–8pm, peak UV 3.2' }).click()
  await page
    .getByRole('dialog', { name: 'Running' })
    .getByRole('button', { name: /Add to Google Calendar/ })
    .click()
  await expect(
    main.getByRole('button', { name: 'Scheduled: Running, Today, 6pm–6:45pm' }),
  ).toBeVisible()
  return main
}

/** The stored record for a Solara event, as the app writes it. */
function recordFor(event: FakeEvent, activityId: string, icon: string) {
  return {
    eventId: event.id,
    calendarId: 'primary',
    activityId,
    title: event.summary,
    icon,
    start: new Date(event.start.dateTime).toISOString(),
    end: new Date(event.end.dateTime).toISOString(),
    timeZone: 'America/Los_Angeles',
    htmlLink: event.htmlLink,
    createdAt: '2026-06-14T17:00:00.000Z',
    updatedAt: '2026-06-14T17:00:00.000Z',
  }
}

function solaraEvent(
  calendar: FakeGoogleCalendar,
  activity: { id: string; icon: string; name: string },
  start: string,
  end: string,
) {
  return calendar.addEvent({
    summary: `${activity.icon} ${activity.name}: lower-UV window`,
    start: { dateTime: start, timeZone: 'America/Los_Angeles' },
    end: { dateTime: end, timeZone: 'America/Los_Angeles' },
    extendedProperties: { private: { solara: '1', solaraActivityId: activity.id } },
  })
}

async function paidRunner(emulators: Emulators, name: string): Promise<Account> {
  const account = await emulators.createAccount(name)
  await emulators.seedPrefs(account, { tier: 'paid', activities: [RUNNING, HIKING] })
  return account
}

test('add a window to Google Calendar, then open, move and remove it', async ({
  page,
  emulators,
  googleCalendar,
}) => {
  const account = await paidRunner(emulators, 'Ria Moss')
  await openDashboard(page, account)
  const main = await scheduleRunningToday(page)
  await expect(
    page.getByRole('status').filter({ hasText: 'Scheduled Running for 6pm' }),
  ).toBeVisible()

  // Google has one tagged event at the recommended time...
  const [event, ...others] = googleCalendar.solaraEvents()
  expect(others).toEqual([])
  expect(event).toMatchObject({
    summary: '🏃 Running: lower-UV window',
    start: { dateTime: '2026-06-15T18:00:00-07:00', timeZone: 'America/Los_Angeles' },
    end: { dateTime: '2026-06-15T18:45:00-07:00' },
    extendedProperties: {
      private: { solara: '1', solaraActivityId: 'run', solaraWindowDate: '2026-06-15' },
    },
  })
  // ...and Firestore has its record.
  await expect
    .poll(() => emulators.readScheduled(account))
    .toEqual({
      [event!.id]: expect.objectContaining({
        eventId: event!.id,
        activityId: 'run',
        start: '2026-06-16T01:00:00.000Z',
        end: '2026-06-16T01:45:00.000Z',
        htmlLink: event!.htmlLink,
        // Firestore's TTL policy deletes it 30 days after it ends.
        expireAt: '2026-07-16T01:45:00Z',
      }),
    })
  await expect(
    main
      .getByRole('region', { name: 'Scheduled' })
      .getByRole('button', { name: 'Scheduled: Running Today · 6pm–6:45pm' }),
  ).toBeVisible()

  // Details: open the event in Google Calendar.
  await main.getByRole('button', { name: 'Scheduled: Running, Today, 6pm–6:45pm' }).click()
  const sheet = page.getByRole('dialog', { name: 'Running' })
  await expect(sheet.getByText('✓ Scheduled')).toBeVisible()
  const link = sheet.getByRole('link', { name: /Open in Google Calendar/ })
  await expect(link).toHaveAttribute('href', event!.htmlLink)
  await expect(link).toHaveAttribute('target', '_blank')
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer')

  // Change time, within the day's lower-UV window.
  await sheet.getByRole('button', { name: 'Change time' }).click()
  await sheet
    .getByRole('combobox', { name: /New start time/ })
    .selectOption({ label: '7pm–7:45pm' })
  await sheet.getByRole('button', { name: 'Save time' }).click()
  await expect(sheet.getByText('Today · 7pm–7:45pm')).toBeVisible()
  expect(googleCalendar.events.get(event!.id)).toMatchObject({
    start: { dateTime: '2026-06-15T19:00:00-07:00' },
    end: { dateTime: '2026-06-15T19:45:00-07:00' },
  })
  await expect
    .poll(async () => (await emulators.readScheduled(account))[event!.id]?.start)
    .toBe('2026-06-16T02:00:00.000Z')
  await expect(
    main.getByRole('button', { name: 'Scheduled: Running, Today, 7pm–7:45pm' }),
  ).toBeVisible()

  // Remove asks first, then deletes the Google event and the record.
  await sheet.getByRole('button', { name: 'Remove from calendar' }).click()
  await sheet.getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(sheet).toBeHidden()
  await expect(main.getByRole('button', { name: /^Scheduled: Running/ })).toHaveCount(0)
  expect(googleCalendar.events.get(event!.id)?.status).toBe('cancelled')
  await expect.poll(() => emulators.readScheduled(account)).toEqual({})
  expectOnlyOwnEventsRead(googleCalendar)
})

test('the dashboard card books the recommended slot and shows it as Scheduled', async ({
  page,
  emulators,
  googleCalendar,
}) => {
  const account = await paidRunner(emulators, 'Ana Kerr')
  await openDashboard(page, account)
  const card = page.locator('[data-testid="activity-card"][data-activity="run"]')
  await card.getByRole('button', { name: /Add to Google Calendar/ }).click()
  const row = card.getByTestId('scheduled-card-row')
  await expect(row.getByText('6pm–6:45pm', { exact: true })).toBeVisible()
  const [event] = googleCalendar.solaraEvents()
  await expect(
    row.getByRole('link', { name: 'Open scheduled Running, 6pm–6:45pm, in Google Calendar' }),
  ).toHaveAttribute('href', event!.htmlLink)
  await expect(card.getByTestId('recommended-slot')).toHaveCount(0)
})

// The event is read away from the app, so it carries the warning itself (ROADMAP item 56).
test('an event booked where the activity is too long for the skin says so', async ({
  page,
  emulators,
  googleCalendar,
}) => {
  const account = await paidRunner(emulators, 'Lia Moreno')
  await openDashboard(page, account)
  const row = (id: string) => page.locator(`[data-testid="plan-ahead-row"][data-activity="${id}"]`)
  const booked = (name: string) =>
    googleCalendar.solaraEvents().find(e => e.summary.includes(name))?.description
  // Two hours of hiking at 4pm are too long for fair skin even with sunscreen.
  const warning = await row('hike').getByTestId('burn-fit').innerText()
  expect(warning).toMatch(/^Too long even with SPF\s50\+/)
  await row('hike').getByRole('button', { name: 'Book' }).click()
  await expect.poll(() => booked('Hiking')).toContain(warning)
  await expect(row('run').getByTestId('burn-fit')).toHaveCount(0)
  await row('run').getByRole('button', { name: 'Book' }).click()
  await expect.poll(() => booked('Running')).toMatch(/^Recommended for 6pm/)
  expect(booked('Running')).not.toContain('Too long')
})

test('moves and deletions made in Google Calendar are reconciled', async ({
  page,
  emulators,
  googleCalendar,
}) => {
  const account = await paidRunner(emulators, 'Theo Park')
  const run = solaraEvent(googleCalendar, RUNNING, '2026-06-15T18:00:00', '2026-06-15T18:45:00')
  const hike = solaraEvent(googleCalendar, HIKING, '2026-06-16T16:00:00', '2026-06-16T18:00:00')
  // Not Solara's: never requested, never shown.
  googleCalendar.addEvent({
    summary: 'Dentist',
    start: { dateTime: '2026-06-15T15:00:00', timeZone: 'America/Los_Angeles' },
    end: { dateTime: '2026-06-15T16:00:00', timeZone: 'America/Los_Angeles' },
  })
  await emulators.seedScheduled(account, recordFor(run, 'run', '🏃'))
  await emulators.seedScheduled(account, recordFor(hike, 'hike', '🥾'))

  await openDashboard(page, account)
  const main = await openCalendar(page)
  const list = main.getByRole('region', { name: 'Scheduled' })
  // Without a Google token, saved items show at once with a reconnect hint.
  await expect(list.getByTestId('scheduled-row')).toHaveCount(2)
  await expect(list.getByRole('button', { name: 'Reconnect to sync' })).toBeVisible()
  expect(googleCalendar.calls).toEqual([])

  // Meanwhile, in Google Calendar: the run moves to 7pm and the hike is deleted.
  googleCalendar.moveEvent(run.id, '2026-06-15T19:00:00-07:00', '2026-06-15T19:45:00-07:00')
  googleCalendar.deleteEvent(hike.id)

  await list.getByRole('button', { name: 'Reconnect to sync' }).click()
  await expect(list.getByText('Updated from Google Calendar: 1 moved, 1 removed.')).toBeVisible()
  await expect(
    main.getByRole('button', { name: 'Scheduled: Running, Today, 7pm–7:45pm' }),
  ).toBeVisible()
  await expect(main.getByRole('button', { name: /^Scheduled: Hiking/ })).toHaveCount(0)
  await expect
    .poll(() => emulators.readScheduled(account))
    .toEqual({ [run.id]: expect.objectContaining({ start: '2026-06-16T02:00:00.000Z' }) })
  await expect(page.getByText('Dentist')).toHaveCount(0)
  expectOnlyOwnEventsRead(googleCalendar)

  // A deleted event that Google no longer lists at all is found by id and dropped.
  googleCalendar.deleteEvent(run.id, { purge: true })
  await page.getByRole('button', { name: /Dashboard/ }).click()
  await openCalendar(page)
  await expect(main.getByRole('button', { name: /^Scheduled: Running/ })).toHaveCount(0)
  await expect.poll(() => emulators.readScheduled(account)).toEqual({})

  // An expired token falls back to the saved list and the reconnect hint.
  const again = solaraEvent(googleCalendar, RUNNING, '2026-06-16T18:00:00', '2026-06-16T18:45:00')
  await emulators.seedScheduled(account, recordFor(again, 'run', '🏃'))
  googleCalendar.expireTokens()
  await page.getByRole('button', { name: /Dashboard/ }).click()
  await openCalendar(page)
  await expect(list.getByTestId('scheduled-row')).toHaveCount(1)
  await expect(list.getByRole('button', { name: 'Reconnect to sync' })).toBeVisible()
})

test('records that ended over 30 days ago are pruned, even past the newest 100', async ({
  page,
  emulators,
}) => {
  const account = await paidRunner(emulators, 'Ivy Lund')
  const record = (eventId: string, start: string, end: string) => ({
    eventId,
    calendarId: 'primary',
    activityId: 'run',
    title: '🏃 Running: lower-UV window',
    icon: '🏃',
    start,
    end,
    timeZone: 'America/Los_Angeles',
    htmlLink: `https://www.google.com/calendar/event?eid=${eventId}`,
    createdAt: '2026-04-01T17:00:00.000Z',
    updatedAt: '2026-04-01T17:00:00.000Z',
  })
  // The live list reads the newest 100 records; these fill it with kept history
  // (ended within the last 30 days)...
  const kept = Array.from({ length: 100 }, (_, i) => {
    const start = Date.parse('2026-05-20T16:00:00.000Z') + i * 6 * 3_600_000
    return record(
      `kept${i}`,
      new Date(start).toISOString(),
      new Date(start + 2_700_000).toISOString(),
    )
  })
  // ...so these expired records are older than everything the list returns.
  const expired = [
    record('expired0', '2026-04-02T16:00:00.000Z', '2026-04-02T16:45:00.000Z'),
    record('expired1', '2026-05-01T16:00:00.000Z', '2026-05-01T16:45:00.000Z'),
  ]
  for (let i = 0; i < kept.length + expired.length; i += 20) {
    await Promise.all(
      [...expired, ...kept].slice(i, i + 20).map(r => emulators.seedScheduled(account, r)),
    )
  }

  await openDashboard(page, account)
  await expect
    .poll(async () => Object.keys(await emulators.readScheduled(account)).sort(), {
      timeout: 15_000,
    })
    .toEqual(kept.map(r => r.eventId).sort())
})

test('another device sees scheduled items; another account sees none', async ({
  page,
  browser,
  baseURL,
  emulators,
  googleCalendar,
}) => {
  const account = await paidRunner(emulators, 'Mia Lund')
  await openDashboard(page, account)
  await scheduleRunningToday(page)
  await expect.poll(async () => Object.keys(await emulators.readScheduled(account))).toHaveLength(1)

  // A second device: a fresh browser with no Google token and no local data.
  const context = await browser.newContext({
    baseURL,
    locale: 'en-US',
    timezoneId: HARNESS_TIMEZONE,
  })
  try {
    const other = await context.newPage()
    const blocked: string[] = []
    await preparePage(other, baseURL!, blocked, googleCalendar)
    await openDashboard(other, account)
    const card = other.locator('[data-testid="activity-card"][data-activity="run"]')
    await expect(card.getByTestId('scheduled-card-row').getByText('6pm–6:45pm')).toBeVisible()
    const main = await openCalendar(other)
    await expect(
      main.getByRole('button', { name: 'Scheduled: Running, Today, 6pm–6:45pm' }),
    ).toBeVisible()
    await expect(
      main.getByRole('region', { name: 'Scheduled' }).getByRole('button', {
        name: 'Reconnect to sync',
      }),
    ).toBeVisible()

    // Signing out and in as someone else shows none of it.
    await accountMenu(other, 'Sign out')
    // Sign-out ends on the landing page; let that load finish first.
    await expect(other.getByRole('heading', { name: 'Know when to go outside' })).toBeVisible()
    const bob = await paidRunner(emulators, 'Bob Lund')
    await openDashboard(other, bob)
    await expect(other.getByTestId('scheduled-card-row')).toHaveCount(0)
    const bobMain = await openCalendar(other)
    await expect(bobMain.getByRole('button', { name: /^Running, Today, 6pm–8pm/ })).toBeVisible()
    await expect(bobMain.getByRole('region', { name: 'Scheduled' })).toHaveCount(0)
    await expect(bobMain.getByRole('button', { name: /^Scheduled:/ })).toHaveCount(0)
    expect(blocked).toEqual([])
  } finally {
    await context.close()
  }
})

/** What became of each Google consent popup so far (FAKE_GIS in fake-google-calendar.ts). */
function calendarPopups(page: Page): Promise<string[]> {
  return page.evaluate(
    () => (window as Window & { __solaraCalendarPopups?: string[] }).__solaraCalendarPopups ?? [],
  )
}

/** Sets what the next Google consent popups do (undefined: they grant access). */
function setCalendarPopup(page: Page, outcome: 'closed' | 'blocked' | undefined) {
  return page.evaluate(value => {
    const w = window as Window & { __solaraCalendarPopup?: string }
    if (value) w.__solaraCalendarPopup = value
    else delete w.__solaraCalendarPopup
  }, outcome)
}

test('closing the Google popup leaves Connect calendar, Scheduled and booking usable', async ({
  page,
  emulators,
  googleCalendar,
}) => {
  const account = await paidRunner(emulators, 'Lena Ford')
  const run = solaraEvent(googleCalendar, RUNNING, '2026-06-15T18:00:00', '2026-06-15T18:45:00')
  await emulators.seedScheduled(account, recordFor(run, 'run', '🏃'))
  await openDashboard(page, account)
  // Real GIS reports a closed popup only through `error_callback` (fake-google-calendar.ts).
  await setCalendarPopup(page, 'closed')
  // Each step waits until its own popup has read the outcome set for it: the screen can
  // look the same before and after a failed attempt, and an outcome changed too early
  // went to the wrong attempt (REVIEW10 QA M2).
  const withPopup = async (outcome: string, action: () => Promise<void>) => {
    const before = (await calendarPopups(page)).length
    await action()
    await expect.poll(async () => (await calendarPopups(page)).slice(before)).toEqual([outcome])
  }

  // Connect calendar: closing the popup is a choice, not an error, and the button is back.
  const connect = page.getByRole('button', { name: 'Connect calendar' })
  await withPopup('closed', () => connect.click())
  await expect(connect).toBeEnabled()
  await expect(page.getByText("Couldn't connect. Try again.")).toHaveCount(0)

  // Booking from the dashboard card reports the failure instead of waiting forever.
  const card = page.locator('[data-testid="activity-card"][data-activity="hike"]')
  await withPopup('closed', () =>
    card.getByRole('button', { name: /Add to Google Calendar/ }).click(),
  )
  await expect(
    page.getByRole('status').filter({ hasText: 'Could not add to Google Calendar.' }),
  ).toBeVisible()

  // Scheduled: the sync goes back to the reconnect hint, and a later try still works.
  const main = await openCalendar(page)
  const list = main.getByRole('region', { name: 'Scheduled' })
  const reconnect = list.getByRole('button', { name: 'Reconnect to sync' })
  const attempt = async (outcome: string) => {
    await withPopup(outcome, () => reconnect.click())
    await expect(list.getByText('Checking Google Calendar…')).toHaveCount(0)
    await expect(reconnect).toBeVisible()
  }
  await attempt('closed')

  // A blocked popup leaves the reconnect hint; once the popup opens, everything works.
  await setCalendarPopup(page, 'blocked')
  await attempt('blocked')
  await setCalendarPopup(page, undefined)
  await reconnect.click()
  await expect(list.getByText('In sync with Google Calendar')).toBeVisible()
  expect(googleCalendar.solaraEvents()).toHaveLength(1)
})

test('with more stored records than one read returns, the upcoming ones still show', async ({
  page,
  emulators,
  googleCalendar,
}) => {
  const account = await paidRunner(emulators, 'Ari Stone')
  // A full read's worth of recent history (ended, but kept for 30 days)...
  const history = Array.from({ length: 100 }, (_, i) => {
    const day = String(1 + (i % 14)).padStart(2, '0')
    const hour = String(6 + Math.floor(i / 14)).padStart(2, '0')
    return {
      ...recordFor(
        {
          id: `past${String(i).padStart(3, '0')}`,
          status: 'confirmed',
          htmlLink: `https://www.google.com/calendar/event?eid=past${i}`,
          summary: '🏃 Running: lower-UV window',
          start: { dateTime: `2026-06-${day}T${hour}:00:00-07:00` },
          end: { dateTime: `2026-06-${day}T${hour}:45:00-07:00` },
        },
        'run',
        '🏃',
      ),
    }
  })
  await Promise.all(history.map(record => emulators.seedScheduled(account, record)))
  // ...and one upcoming run tonight.
  const run = solaraEvent(googleCalendar, RUNNING, '2026-06-15T18:00:00', '2026-06-15T18:45:00')
  await emulators.seedScheduled(account, recordFor(run, 'run', '🏃'))

  await openDashboard(page, account)
  const main = await openCalendar(page)
  await expect(
    main
      .getByRole('region', { name: 'Scheduled' })
      .getByRole('button', { name: 'Scheduled: Running Today · 6pm–6:45pm' }),
  ).toBeVisible()
})
