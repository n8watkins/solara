import type { Locator, Page } from '@playwright/test'
import { expect, openDashboard, test, uvStrip, type Emulators } from './fixtures'

// The notice that a morning summary arrived while the app is open
// (components/MorningSummaryNotice.tsx). It loads on demand, for an account only, so this
// checks that the page still listens once the dashboard is up.
//
// Google's push servers cannot be reached from here. When a push arrives and a page is
// open, Firebase's service worker hands it to that page as a message event; the test sends
// the page the same event, and everything after it is the app's own code and Firebase's.

const READY = 'Your latest local-morning planning summary is ready.'

async function pushArrives(page: Page): Promise<void> {
  await page.evaluate(() => {
    navigator.serviceWorker.dispatchEvent(
      new MessageEvent('message', {
        data: {
          isFirebaseMessaging: true,
          messageType: 'push-received',
          from: '000000000000',
          fcmMessageId: 'morning-summary',
          data: { title: 'Your UV day', body: 'UV peaks at 9 around 1pm.' },
        },
      }),
    )
  })
}

/** Signs in to an account's dashboard and sends it pushes until the notice shows. */
async function summaryShows(page: Page, emulators: Emulators): Promise<Locator> {
  const account = await emulators.createAccount('Morning Summary')
  await emulators.seedPrefs(account, { tier: 'paid' })
  await openDashboard(page, account)
  const notice = page.getByRole('status').filter({ hasText: READY })
  await expect(notice).toHaveCount(0)

  // Nothing on the page tells when Firebase Messaging has loaded, so the push repeats
  // until it is heard; the notice shows once however often it comes.
  await expect(async () => {
    await pushArrives(page)
    await expect(notice).toBeVisible({ timeout: 500 })
  }).toPass()
  await expect(notice).toHaveCount(1)
  return notice
}

test('a morning summary that arrives while Solara is open says so until dismissed', async ({
  page,
  emulators,
}) => {
  const notice = await summaryShows(page, emulators)
  await notice.getByRole('button', { name: 'Dismiss' }).click()
  await expect(notice).toHaveCount(0)
})

test('the morning summary notice can still be dismissed after moving around the app', async ({
  page,
  emulators,
}) => {
  const notice = await summaryShows(page, emulators)
  // Changing view renders the whole app again, around a notice that is still up.
  await page.getByRole('button', { name: 'Calendar', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Calendar', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click()
  await expect(uvStrip(page)).toBeVisible()
  await expect(notice).toHaveCount(1)

  await notice.getByRole('button', { name: 'Dismiss' }).click()
  await expect(notice).toHaveCount(0)
})
