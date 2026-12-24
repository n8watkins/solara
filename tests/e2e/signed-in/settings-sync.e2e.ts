import { accountMenu, expect, openDashboard, preparePage, RUNNING, test as base } from './fixtures'
import type { Account, Page } from './fixtures'
import type { BrowserContext } from '@playwright/test'

// One account open in two places, offline, and across a deploy (lib/account-sync.ts): a
// session saves only what was changed in it, onto what the account holds by then, and
// keeps a change it cannot save until it can.

const test = base.extend<{ openElsewhere: (account: Account) => Promise<Page> }>({
  // Opens the account on another device.
  openElsewhere: async ({ browser, baseURL, blockedRequests, googleCalendar }, provide) => {
    const contexts: BrowserContext[] = []
    await provide(async account => {
      const context = await browser.newContext({ baseURL })
      contexts.push(context)
      const page = await context.newPage()
      await preparePage(page, baseURL!, blockedRequests, googleCalendar)
      await openDashboard(page, account)
      return page
    })
    await Promise.all(contexts.map(context => context.close()))
  },
})

const settingsDialog = (page: Page) => page.getByRole('dialog', { name: 'Settings' })

/** The notice that a change is not saved to the account yet. */
const notSaved = (page: Page) => page.getByRole('alert').filter({ hasText: 'cloud sync failed' })

/** Changes one setting and saves it. */
async function saveSetting(
  page: Page,
  tab: 'Sun profile' | 'Display',
  label: string,
  value: string,
) {
  await accountMenu(page, 'Settings')
  const settings = settingsDialog(page)
  await settings.getByRole('tab', { name: tab }).click()
  await settings.getByLabel(label, { exact: true }).selectOption(value)
  await settings.getByRole('button', { name: 'Save settings' }).click()
  await expect(settings).toBeHidden()
}

/** Opens Settings once, so its code is in the page before the connection or a deploy goes. */
async function loadSettings(page: Page) {
  await accountMenu(page, 'Settings')
  await settingsDialog(page).getByRole('tab', { name: 'Display' }).click()
  await settingsDialog(page).getByRole('button', { name: 'Cancel' }).click()
  await expect(settingsDialog(page)).toBeHidden()
}

test("two open sessions keep each other's changes", async ({ page, emulators, openElsewhere }) => {
  const account = await emulators.createAccount('Ana Ruiz')
  await emulators.seedPrefs(account, { activities: [RUNNING] })
  await openDashboard(page, account)
  const tablet = await openElsewhere(account)

  await saveSetting(page, 'Sun profile', 'Skin type', 'very-fair')
  await page.getByRole('button', { name: '+ Add activity' }).first().click()
  const add = page.getByRole('dialog', { name: 'Add activity' })
  await add
    .getByRole('button', { name: /^Hiking/ })
    .first()
    .click()
  await add.getByRole('button', { name: 'Done' }).click()
  await expect
    .poll(async () => (await emulators.readPrefs(account))?.activities)
    .toMatchObject([{ name: 'Running' }, { name: 'Hiking' }])

  // Regression: the tablet, still showing the plan from before, used to write all of it
  // back with any save, even one that changed nothing.
  await accountMenu(tablet, 'Settings')
  await settingsDialog(tablet).getByRole('button', { name: 'Save settings' }).click()
  await saveSetting(tablet, 'Display', 'Time format', '24h')
  await expect.poll(async () => (await emulators.readPrefs(account))?.clockFormat).toBe('24h')
  expect(await emulators.readPrefs(account)).toMatchObject({
    skinType: 'very-fair',
    activities: [{ name: 'Running' }, { name: 'Hiking' }],
  })
  // It now shows the other session's changes too.
  await expect(tablet.getByText('Now · very fair skin, no SPF')).toBeVisible()
  await expect(tablet.getByRole('button', { name: 'Edit Hiking' })).toBeVisible()
})

test('coming back to an open Solara shows what another device changed', async ({
  page,
  emulators,
  openElsewhere,
}) => {
  const account = await emulators.createAccount('Bo Lindqvist')
  await emulators.seedPrefs(account)
  await openDashboard(page, account)
  const phone = await openElsewhere(account)
  await saveSetting(phone, 'Sun profile', 'Skin type', 'olive')
  await expect.poll(async () => (await emulators.readPrefs(account))?.skinType).toBe('olive')
  await expect(page.getByText('Now · fair skin, no SPF')).toBeVisible()

  await page.clock.fastForward('02:00')
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByText('Now · olive skin, no SPF')).toBeVisible()
})

test('a change made offline is saved the next time Solara opens', async ({
  page,
  context,
  emulators,
}) => {
  const account = await emulators.createAccount('Cleo Marsh')
  await emulators.seedPrefs(account)
  await openDashboard(page, account)
  await saveSetting(page, 'Display', 'Time format', '24h')
  await expect.poll(async () => (await emulators.readPrefs(account))?.clockFormat).toBe('24h')

  await context.setOffline(true)
  await saveSetting(page, 'Sun profile', 'Skin type', 'very-fair')
  // Regression: nothing said the change was only on this device.
  await expect(notSaved(page)).toBeVisible()
  await expect(page.getByText('Now · very fair skin, no SPF')).toBeVisible()

  // Closed before the connection returns. Regression: the change was gone after this.
  await page.goto('about:blank')
  await context.setOffline(false)
  await page.goto('/app/')
  await expect(page.getByText('Now · very fair skin, no SPF')).toBeVisible()
  await expect.poll(async () => (await emulators.readPrefs(account))?.skinType).toBe('very-fair')
  await expect(notSaved(page)).toHaveCount(0)
})

test("a change made offline is saved beside another device's once back online", async ({
  page,
  context,
  emulators,
  openElsewhere,
}) => {
  const account = await emulators.createAccount('Dov Hart')
  await emulators.seedPrefs(account)
  await openDashboard(page, account)
  const laptop = await openElsewhere(account)
  await loadSettings(page)

  await context.setOffline(true)
  await saveSetting(page, 'Sun profile', 'Skin type', 'very-fair')
  await expect(notSaved(page)).toBeVisible()
  await saveSetting(laptop, 'Display', 'Time format', '24h')
  await expect.poll(async () => (await emulators.readPrefs(account))?.clockFormat).toBe('24h')

  // Without a tap on "Retry sync".
  await context.setOffline(false)
  await expect.poll(async () => (await emulators.readPrefs(account))?.skinType).toBe('very-fair')
  expect((await emulators.readPrefs(account))?.clockFormat).toBe('24h')
  await expect(notSaved(page)).toHaveCount(0)
})

test('a language chosen offline shows once back online', async ({ page, context, emulators }) => {
  const account = await emulators.createAccount('Elsa Prieto')
  await emulators.seedPrefs(account)
  await openDashboard(page, account)
  await loadSettings(page)

  await context.setOffline(true)
  await saveSetting(page, 'Display', 'Language', 'es')
  // The page reloads to change its language, which offline could leave no page at all.
  await expect(notSaved(page)).toBeVisible()

  await context.setOffline(false)
  await expect(page.getByRole('button', { name: 'Menú de la cuenta' })).toBeVisible()
  await expect.poll(async () => (await emulators.readPrefs(account))?.language).toBe('es')
})

test('settings still save in a tab left open across a deploy', async ({ page, emulators }) => {
  const loaded = new Set<string>()
  page.on('response', response => loaded.add(response.url()))
  const account = await emulators.createAccount('Femi Adeyemi')
  await emulators.seedPrefs(account)
  await openDashboard(page, account)
  await loadSettings(page)

  // A deploy replaces every file of the last one: what this tab has not loaded is gone.
  const kept = new Set(loaded)
  await page.route('**/_next/static/**', route =>
    kept.has(route.request().url()) ? route.fallback() : route.fulfill({ status: 404 }),
  )
  // Regression: the first save fetched its code only then, so it failed, as did "Retry sync".
  await saveSetting(page, 'Sun profile', 'Skin type', 'very-fair')
  await expect.poll(async () => (await emulators.readPrefs(account))?.skinType).toBe('very-fair')
  await expect(notSaved(page)).toHaveCount(0)
})
