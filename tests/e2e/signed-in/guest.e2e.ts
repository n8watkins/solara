import {
  accountMenu,
  completeGoogleSignIn,
  expect,
  HIKING,
  openDashboard,
  preparePage,
  signIn,
  startAsGuest,
  test,
  uvStrip,
} from './fixtures'
import type { Page } from './fixtures'

// Guest mode (decision D7): a guest's plan carries into a brand-new account on its
// first sign-in, never into an account that already exists, and never into a later
// account on the same browser (W1-B isolation still holds).

/** The guest adds Running, the one activity the guest plan holds. */
async function addRunning(page: Page) {
  await page.getByRole('button', { name: '+ Add activity' }).first().click()
  const add = page.getByRole('dialog', { name: 'Add activity' })
  await add.getByRole('button', { name: /^Running 45 min/ }).click()
  await add.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByRole('button', { name: 'Edit Running' })).toBeVisible()
}

function guestPlan(page: Page) {
  return page.evaluate(() => localStorage.getItem('solara_guest'))
}

/** Changes one of the guest's Display settings. */
async function saveDisplaySetting(page: Page, label: string, value: string) {
  await page.getByRole('banner').getByRole('button', { name: 'Settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await settings.getByRole('tab', { name: 'Display' }).click()
  await settings.getByLabel(label, { exact: true }).selectOption(value)
  await settings.getByRole('button', { name: 'Save settings' }).click()
}

test('two guest tabs keep what each other changed', async ({
  page,
  context,
  baseURL,
  blockedRequests,
  googleCalendar,
}) => {
  await startAsGuest(page)
  const second = await context.newPage()
  await preparePage(second, baseURL!, blockedRequests, googleCalendar)
  await second.goto('/app/')
  await expect(uvStrip(second)).toBeVisible()

  await addRunning(page)
  // The other tab shows it, and keeps it when it saves a setting of its own.
  await expect(second.getByRole('button', { name: 'Edit Running' })).toBeVisible()
  await saveDisplaySetting(second, 'Time format', '24h')
  await expect(second.getByRole('dialog', { name: 'Settings' })).toBeHidden()
  // Regression: Running was gone from the plan after this.
  const plan = await guestPlan(page)
  expect(plan).toContain('"name":"Running"')
  expect(plan).toContain('"clockFormat":"24h"')
  await expect(page.getByRole('button', { name: 'Edit Running' })).toBeVisible()
})

test("a guest's language carries into a new account", async ({ page, emulators }) => {
  await startAsGuest(page)
  await saveDisplaySetting(page, 'Language', 'es')
  const signInButton = page.getByRole('banner').getByRole('button', { name: 'Iniciar sesión' })
  await expect(signInButton).toBeVisible()

  const account = await emulators.createAccount('Gael Nuevo')
  await completeGoogleSignIn(page, account, () => signInButton.click())
  // Regression: the new account was on Automatic, so the app went back to English.
  await expect.poll(async () => (await emulators.readPrefs(account))?.language).toBe('es')
  await expect(page.getByRole('button', { name: 'Menú de la cuenta' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Menú de la cuenta' })).toBeVisible()
})

test('signing in from the header keeps the place on the page', async ({ page, emulators }) => {
  // Also right after setup, whose dashboard opened at its top.
  await startAsGuest(page)
  const place = () => page.evaluate(() => Math.round(window.scrollY))
  expect(await place()).toBe(0)
  await page.evaluate(() => window.scrollTo(0, 300))

  const account = await emulators.createAccount('Noa Lind')
  await completeGoogleSignIn(page, account, () =>
    page.getByRole('banner').getByRole('button', { name: 'Sign in' }).click(),
  )
  await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible()
  await expect(uvStrip(page)).toBeVisible()
  expect(await place()).toBe(300)
})

test('a guest plan carries into a new account on first sign-in', async ({ page, emulators }) => {
  await startAsGuest(page, { skinType: 'Olive' })
  await addRunning(page)
  // Nothing is written anywhere but this browser while signed out.
  expect(await guestPlan(page)).toContain('"tier":"anonymous"')

  const account = await emulators.createAccount('Gia New')
  await completeGoogleSignIn(page, account, () =>
    page.getByRole('banner').getByRole('button', { name: 'Sign in' }).click(),
  )

  await expect(page.getByRole('button', { name: 'Account menu' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit Running' })).toBeVisible()
  await expect(page.getByText('Now · olive skin, no SPF')).toBeVisible()
  // The free plan sees tomorrow.
  await expect(page.getByRole('button', { name: 'Tomorrow', exact: true })).toBeVisible()
  await expect
    .poll(() => emulators.readPrefs(account))
    .toMatchObject({
      uid: account.uid,
      tier: 'free',
      skinType: 'olive',
      location: { city: 'Los Angeles' },
      activities: [{ id: 'run', name: 'Running' }],
    })
  expect(await guestPlan(page)).toBeNull()
  // The guest plan became the account: nothing was left behind, so there is no notice.
  await expect(page.getByText('Welcome back')).toHaveCount(0)

  await page.reload()
  await expect(page.getByRole('button', { name: 'Edit Running' })).toBeVisible()
})

test('a returning account keeps its own plan, and no later account inherits the guest plan', async ({
  page,
  emulators,
}) => {
  const returning = await emulators.createAccount('Ravi Back')
  await emulators.seedPrefs(returning, { tier: 'paid', activities: [HIKING] })

  await startAsGuest(page, { skinType: 'Olive' })
  await addRunning(page)

  // Sign in from the save-plan upsell (asking for a second activity).
  await page.getByRole('button', { name: '+ Add activity' }).click()
  const upsell = page.getByRole('status', { name: 'Save your plan, sign in free' })
  await completeGoogleSignIn(page, returning, () =>
    upsell.getByRole('button', { name: 'Sign in free' }).click(),
  )

  await expect(page.getByRole('button', { name: 'Edit Hiking' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit Running' })).toHaveCount(0)
  await expect(page.getByText('Now · fair skin, no SPF')).toBeVisible()
  await expect(page.getByRole('banner').getByText('Pro', { exact: true })).toBeVisible()
  expect(await emulators.readPrefs(returning)).toMatchObject({
    tier: 'paid',
    skinType: 'fair',
    activities: [{ id: 'hike', name: 'Hiking' }],
  })
  expect(await guestPlan(page)).toBeNull()

  // The person is told, once, that the account kept its own plan and what the guest
  // plan held that was not added to it.
  const notice = page.getByRole('status').filter({ hasText: 'Welcome back' })
  await expect(notice).toBeVisible()
  await expect(notice).toContainText('kept its own plan')
  await expect(notice).toContainText('Running')
  await expect(notice).toContainText('Skin type: Olive')
  await notice.getByRole('button', { name: 'Got it' }).click()
  await expect(notice).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Edit Hiking' })).toBeVisible()
  await expect(page.getByText('Welcome back')).toHaveCount(0)

  // After sign-out, the next new account on this browser starts from its own setup.
  await accountMenu(page, 'Sign out')
  await expect(page.getByRole('heading', { name: 'Know when to go outside' })).toBeVisible()
  const next = await emulators.createAccount('Nia Next')
  await signIn(page, next, { skinType: 'Medium' })
  await expect(uvStrip(page)).toBeVisible()
  await expect(page.getByText('No activities set up yet')).toBeVisible()
  await expect
    .poll(() => emulators.readPrefs(next))
    .toMatchObject({ uid: next.uid, tier: 'free', skinType: 'medium', activities: [] })
})

test('an old bookmark of / opens the app for a signed-in account', async ({ page, emulators }) => {
  const account = await emulators.createAccount('Bo Mark')
  await emulators.seedPrefs(account, { activities: [HIKING] })
  await openDashboard(page, account)

  await page.goto('/')
  await expect(page).toHaveURL(/\/app\/$/)
  await expect(page.getByRole('button', { name: 'Edit Hiking' })).toBeVisible()
})

test('"Sign in" on the landing page signs a returning account straight in', async ({
  page,
  emulators,
}) => {
  const account = await emulators.createAccount('Lu Land')
  await emulators.seedPrefs(account, { activities: [HIKING] })
  await page.goto('/')
  await page.getByRole('banner').getByRole('link', { name: 'Sign in' }).click()
  await completeGoogleSignIn(page, account, () =>
    page.getByRole('button', { name: 'Continue with Google' }).click(),
  )
  await expect(page.getByRole('button', { name: 'Edit Hiking' })).toBeVisible()
})

test('a new account signing in from the landing page finishes setup', async ({
  page,
  emulators,
}) => {
  const account = await emulators.createAccount('Fin Setup')
  await page.goto('/app/?signin')
  await completeGoogleSignIn(page, account, () =>
    page.getByRole('button', { name: 'Continue with Google' }).click(),
  )
  await expect(page.getByRole('heading', { name: 'Where are you?' })).toBeVisible()
  await page.getByLabel('City or location').fill('Los Angeles')
  await page.getByRole('button', { name: 'Go' }).click()
  await page.getByRole('button', { name: /Continue/ }).click()
  await page.getByRole('button', { name: /^Dark/ }).click()
  await page.getByRole('button', { name: /Continue/ }).click()
  await expect(page.getByRole('heading', { name: 'Finish setting up' })).toBeVisible()
  await page.getByRole('button', { name: /Finish setup/ }).click()
  await expect(uvStrip(page)).toBeVisible()
  await expect
    .poll(() => emulators.readPrefs(account))
    .toMatchObject({ uid: account.uid, tier: 'free', skinType: 'dark' })
})
