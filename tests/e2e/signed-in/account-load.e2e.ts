import { accountMenu, expect, openDashboard, RUNNING, test, uvStrip } from './fixtures'
import type { Account, Emulators, Page } from './fixtures'

// A returning account whose saved plan cannot be loaded, or no longer exists
// (lib/use-account.ts, lib/account-sync.ts, lib/session.ts), and what a visit reads.

/** Makes Firestore unreachable while the browser says it is online. */
async function cutFirestore(page: Page): Promise<() => Promise<void>> {
  const firestore = (url: URL) =>
    url.pathname.startsWith('/google.firestore.v1.Firestore/') ||
    url.pathname.startsWith('/v1/projects/')
  await page.route(firestore, route => route.abort('connectionfailed'))
  return () => page.unroute(firestore)
}

const settingsDialog = (page: Page) => page.getByRole('dialog', { name: 'Settings' })

async function saveSkinType(page: Page, value: string) {
  await accountMenu(page, 'Settings')
  await settingsDialog(page).getByLabel('Skin type', { exact: true }).selectOption(value)
  await settingsDialog(page).getByRole('button', { name: 'Save settings' }).click()
  await expect(settingsDialog(page)).toBeHidden()
}

const loadFailed = (page: Page) =>
  page.getByRole('heading', { name: 'Your account could not load' })

const unreachable = (page: Page) =>
  page.getByRole('alert').filter({ hasText: "Solara can't reach your account" })

const notSaved = (page: Page) => page.getByRole('alert').filter({ hasText: 'cloud sync failed' })

/** Whether the app's content is inert (shown, but not accepting input). */
const appInert = (page: Page) =>
  page.evaluate(() => !!document.querySelector<HTMLElement>('[aria-busy="true"]')?.inert)

test('a dashboard whose account cannot be read stays, and keeps what is changed in it', async ({
  page,
  emulators,
}) => {
  const account = await emulators.createAccount('Gus Moreau')
  await emulators.seedPrefs(account, { activities: [RUNNING] })
  await openDashboard(page, account)

  const reconnect = await cutFirestore(page)
  await page.reload()
  // Regression: "Your account could not load" took the dashboard's place.
  await expect(unreachable(page).or(loadFailed(page))).toBeVisible({ timeout: 30_000 })
  await expect(loadFailed(page)).toHaveCount(0)
  await expect(uvStrip(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit Running' })).toBeVisible()

  // Another device saves meanwhile.
  await emulators.seedPrefs(account, { activities: [RUNNING], sunscreen: true })
  await saveSkinType(page, 'very-fair')
  await expect(page.getByText('Now · very fair skin, no SPF')).toBeVisible()

  // Still there after a restart that cannot reach the account either.
  await page.reload()
  await expect(unreachable(page).or(notSaved(page)).first()).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('Now · very fair skin, no SPF')).toBeVisible()
  expect((await emulators.readPrefs(account))?.skinType).toBe('fair')

  await reconnect()
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect
    .poll(() => emulators.readPrefs(account), { timeout: 30_000 })
    .toMatchObject({ skinType: 'very-fair', sunscreen: true, activities: [{ name: 'Running' }] })
  await expect(unreachable(page)).toHaveCount(0)
  await expect(notSaved(page)).toHaveCount(0)
})

test('Retry loads the account over the dashboard that stayed', async ({ page, emulators }) => {
  const account = await emulators.createAccount('Hana Sato')
  await emulators.seedPrefs(account)
  await openDashboard(page, account)
  const reconnect = await cutFirestore(page)
  await page.reload()
  await expect(unreachable(page)).toBeVisible({ timeout: 30_000 })

  await reconnect()
  await emulators.seedPrefs(account, { skinType: 'olive' })
  await unreachable(page).getByRole('button', { name: 'Retry' }).click()
  await expect(page.getByText('Now · olive skin, no SPF')).toBeVisible({ timeout: 30_000 })
  await expect(unreachable(page)).toHaveCount(0)
})

test('without the sign-in code the dashboard stays read-only, with a Retry that works', async ({
  page,
  emulators,
}) => {
  const account = await emulators.createAccount('Ines Duarte')
  await emulators.seedPrefs(account, { activities: [RUNNING] })
  // Text only the Firebase Auth SDK carries, to recognize its file.
  let authFile = ''
  page.on('response', response => {
    if (!response.url().endsWith('.js')) return
    void response.text().then(
      code => {
        if (code.includes('auth/argument-error') || code.includes('"argument-error"')) {
          authFile = response.url()
        }
      },
      () => {},
    )
  })
  await openDashboard(page, account)
  await expect.poll(() => authFile).not.toBe('')

  await page.route(authFile, route => route.abort('connectionfailed'))
  await page.reload()
  const notice = page
    .getByRole('alert')
    .filter({ hasText: 'Could not load your saved account. Nothing was changed.' })
  await expect(notice).toBeVisible()
  await expect(loadFailed(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Edit Running' })).toBeVisible()
  expect(await appInert(page)).toBe(true)

  await page.unroute(authFile)
  await notice.getByRole('button', { name: 'Retry' }).click()
  await expect.poll(() => appInert(page)).toBe(false)
  await expect(notice).toHaveCount(0)
})

/** Solara's entries in localStorage, other than the device settings that stay. */
function accountKeys(page: Page) {
  return page.evaluate(() =>
    Object.keys(localStorage)
      .filter(key => key.startsWith('solara_'))
      .filter(key => !['solara_theme', 'solara_install_dismissed'].includes(key)),
  )
}

/** The account, open here, is deleted on another device. */
async function deletedElsewhere(page: Page, emulators: Emulators, account: Account) {
  await emulators.deleteAccount(account)
  // The Auth server's answer for a deleted account's session. The emulator only says that
  // the token is invalid (INVALID_REFRESH_TOKEN), which the server says of a garbled one.
  await page.route('**/securetoken.googleapis.com/v1/token*', async route => {
    const response = await route.fetch()
    const body = await response.text()
    await route.fulfill({
      response,
      body: body.replaceAll('INVALID_REFRESH_TOKEN', 'USER_NOT_FOUND'),
    })
  })
}

test('an account deleted on another device leaves nothing on this one', async ({
  page,
  emulators,
}) => {
  const account = await emulators.createAccount('Jon Vega')
  await emulators.seedPrefs(account, { activities: [RUNNING] })
  await openDashboard(page, account)
  await page.evaluate(() => {
    localStorage.setItem('solara_vitamin_d_log:someone-else', '{"version":1,"entries":[{}]}')
  })
  expect(await accountKeys(page)).toEqual(
    expect.arrayContaining(['solara_prefs', 'solara_forecast', 'solara_account_owner']),
  )

  await deletedElsewhere(page, emulators, account)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Where are you?' })).toBeVisible()
  // Regression: the plan, the forecast's place and the account marker stayed.
  await expect
    .poll(() => accountKeys(page), { timeout: 15_000 })
    .toEqual(['solara_vitamin_d_log:someone-else'])
})

test('a session that only ended keeps what this browser has for the next sign-in', async ({
  page,
  emulators,
}) => {
  const account = await emulators.createAccount('Kim Adler')
  await emulators.seedPrefs(account)
  await openDashboard(page, account)
  // Auth ends a disabled account's session as it does a deleted one's.
  await emulators.disableAccount(account)
  const asked = page.waitForResponse('**/securetoken.googleapis.com/v1/token*')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Where are you?' })).toBeVisible()
  await asked
  // Proving an absence: give a wrong clean-up a moment.
  await page.waitForTimeout(1000)
  expect(await accountKeys(page)).toEqual(
    expect.arrayContaining(['solara_prefs', 'solara_account_owner']),
  )
})

test('an open tab whose account is gone goes back to setup instead of failing to sync', async ({
  page,
  emulators,
}) => {
  const account = await emulators.createAccount('Lea Brandt')
  await emulators.seedPrefs(account)
  await openDashboard(page, account)
  await deletedElsewhere(page, emulators, account)

  await saveSkinType(page, 'olive')
  await expect(page.getByRole('heading', { name: 'Where are you?' })).toBeVisible()
  await expect(notSaved(page)).toHaveCount(0)
  await expect.poll(() => accountKeys(page)).toEqual([])
  expect(await emulators.readPrefs(account)).toBeNull()
})

test('a trip to the calendar and back reads no event again', async ({ page, emulators }) => {
  const account = await emulators.createAccount('Mia Olsen')
  await emulators.seedPrefs(account, { activities: [RUNNING] })
  await emulators.seedEvents(account, [
    {
      key: 'a'.repeat(32),
      source: 'file',
      seriesId: 'a'.repeat(32),
      title: 'Harbor picnic',
      start: '2026-06-16T19:00:00.000Z',
      end: '2026-06-16T20:00:00.000Z',
      timeZone: 'America/Los_Angeles',
      where: '',
      lat: 34.05,
      lon: -118.24,
      placeLabel: 'Los Angeles, California',
      placeGuessed: false,
      activityId: '',
      url: '',
      createdAt: '2026-06-01T17:00:00.000Z',
      updatedAt: '2026-06-01T17:00:00.000Z',
    },
  ])
  // Each new Firestore listener reads everything it follows once.
  const listeners: string[] = []
  page.on('request', request => {
    if (!request.url().includes('/google.firestore.v1.Firestore/Listen/')) return
    for (const value of new URLSearchParams(request.postData() ?? '').values()) {
      if (value.includes('"addTarget"')) listeners.push(value)
    }
  })
  await openDashboard(page, account)
  const events = page.getByTestId('events-section')
  await expect(events).toContainText('Harbor picnic')
  await expect(page.getByTestId('google-calendar-events').getByRole('button')).not.toHaveCount(0)
  await expect(page.getByTestId('outlook-calendar-events').getByRole('button')).not.toHaveCount(0)
  expect(listeners.length).toBeGreaterThan(0)

  const before = listeners.length
  await page.getByRole('button', { name: 'Calendar', exact: true }).click()
  await expect(events).toHaveCount(0)
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click()
  await expect(events).toContainText('Harbor picnic')
  await expect(page.getByTestId('google-calendar-events').getByRole('button')).not.toHaveCount(0)
  // Proving an absence: a listener's request follows its section by a moment.
  await page.waitForTimeout(1000)
  expect(listeners.slice(before)).toEqual([])
})
