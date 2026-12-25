import type { Page } from '@playwright/test'
import {
  completeGoogleSignIn,
  completeSetup,
  expect,
  openDashboard,
  startAsGuest,
  test,
  uvStrip,
  type Account,
  type Emulators,
} from './fixtures'

// Where the page is when the dashboard shows. A dashboard that replaces another screen
// starts at the top with focus on its heading; a reload, a change of view and the
// loading screen never take the page somewhere its reader did not go.
//
// The dashboard fills in from the top down after it shows, which is what used to drag
// the page along: the browser kept the footer, the one thing already there, in place.

const PHONE = { width: 390, height: 844 }

const scrollY = (page: Page) => page.evaluate(() => window.scrollY)
const heading = (page: Page) => page.getByRole('heading', { level: 1, name: 'UV dashboard' })

async function paidAccount(emulators: Emulators): Promise<Account> {
  const account = await emulators.createAccount('Arrival')
  await emulators.seedPrefs(account, { tier: 'paid' })
  return account
}

/** The last part of a Pro dashboard to arrive, far below the fold. */
async function dashboardFilled(page: Page): Promise<void> {
  await expect(uvStrip(page)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Show my Outlook events' })).toBeAttached()
}

async function expectStartsAtTheTop(page: Page): Promise<void> {
  await dashboardFilled(page)
  await expect(heading(page)).toBeFocused()
  expect(await scrollY(page)).toBe(0)
}

/** Scrolls as a person would, and returns how far the page really moved. */
async function wheel(page: Page, by: number): Promise<number> {
  await page.mouse.wheel(0, by)
  await expect.poll(() => scrollY(page)).toBeGreaterThan(0)
  return scrollY(page)
}

test('signing in from the last step of setup opens the dashboard at the top', async ({
  page,
  emulators,
}) => {
  const account = await paidAccount(emulators)
  await completeSetup(page)
  await completeGoogleSignIn(page, account, () =>
    page.getByRole('button', { name: 'Continue with Google' }).click(),
  )
  await expectStartsAtTheTop(page)
})

test('signing in from the sign-in screen opens the dashboard at the top', async ({
  page,
  emulators,
}) => {
  await page.setViewportSize(PHONE)
  const account = await paidAccount(emulators)
  await page.goto('/app/?signin')
  const signIn = page.getByRole('button', { name: 'Continue with Google' })
  await expect(signIn).toBeVisible()
  await wheel(page, 200)
  await completeGoogleSignIn(page, account, () => signIn.click())
  await expectStartsAtTheTop(page)
})

test('signing in from a scrolled guest dashboard opens the account at the top', async ({
  page,
  emulators,
}) => {
  await page.setViewportSize(PHONE)
  const account = await paidAccount(emulators)
  await startAsGuest(page)
  // A later visit, so nothing is left over from setup.
  await page.reload()
  await expect(uvStrip(page)).toBeVisible()
  await wheel(page, 5000)
  await completeGoogleSignIn(page, account, () =>
    page.getByRole('banner').getByRole('button', { name: 'Sign in' }).click(),
  )
  await expectStartsAtTheTop(page)
})

test('scrolling the loading screen does not send the dashboard to the bottom', async ({ page }) => {
  await startAsGuest(page)
  // Hold the app's scripts, so the loading screen stays until it has been scrolled.
  let release = () => {}
  const held = new Promise<void>(resolve => (release = resolve))
  await page.route('**/_next/static/**/*.js', async route => {
    await held
    await route.fallback()
  })
  await page.reload({ waitUntil: 'commit' })
  await expect(page.getByText('Loading', { exact: false })).toBeVisible()
  const nudged = await wheel(page, 200)
  release()
  await expect(uvStrip(page)).toBeVisible()
  await page.waitForLoadState('networkidle')
  expect(await scrollY(page)).toBe(nudged)
})

test('a reload and a change of view leave the page where it was', async ({ page, emulators }) => {
  await openDashboard(page, await paidAccount(emulators))
  await dashboardFilled(page)
  // Short enough that both views scroll, even a calendar with nothing on it.
  await page.setViewportSize({ width: 1280, height: 320 })
  // Less than the loading screen can scroll, so the browser can restore it on a reload.
  await page.evaluate(() => window.scrollTo(0, 40))
  await page.reload()
  await dashboardFilled(page)
  expect(await scrollY(page)).toBe(40)
  await expect(heading(page)).not.toBeFocused()

  for (const view of ['Calendar', 'Dashboard']) {
    const tab = page.getByRole('button', { name: view, exact: true })
    // Not click(), which scrolls its target clear of the sticky header first.
    await tab.dispatchEvent('click')
    await expect(tab).toHaveAttribute('aria-current', 'page')
    await expect(page.getByRole('heading', { level: 1 })).not.toBeFocused()
    expect(await scrollY(page)).toBe(40)
  }
})
