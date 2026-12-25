// The screens large-text.spec.ts checks with the browser's font size doubled.
import { expect, type Locator, type Page, type Route } from '@playwright/test'
import { HARNESS_NOW_MS } from './clock'
import { buildRawForecast } from './fixtures'

/** The person's plan the design preview starts from (tests/e2e/preview.spec.ts). */
const GUEST_PLAN = JSON.stringify({
  prefs: {
    uid: '',
    schemaVersion: 2,
    location: {
      lat: 34.05,
      lon: -118.24,
      city: 'Los Angeles',
      region: 'California',
      timezone: 'America/Los_Angeles',
    },
    savedLocations: [],
    skinType: 'olive',
    sunscreen: false,
    activities: [],
    tier: 'anonymous',
    onboardingComplete: true,
    hiddenActivitySuggestionIds: [],
    collapsedActivityCategories: [],
    notificationHour: 7,
  },
  since: '2026-06-15',
})

const PASADENA = {
  name: 'Pasadena',
  admin1: 'California',
  country: 'United States',
  latitude: 34.1478,
  longitude: -118.1445,
  timezone: 'America/Los_Angeles',
}

/** Stands in for Open-Meteo; every other site stays blocked (capture.ts). */
export function answerWeather(route: Route, url: URL): Promise<void> | false {
  if (url.hostname === 'geocoding-api.open-meteo.com')
    return route.fulfill({ json: { results: [PASADENA] } })
  if (url.hostname === 'api.open-meteo.com')
    return route.fulfill({
      json: { ...buildRawForecast(HARNESS_NOW_MS), current: { uv_index: 6.4 } },
    })
  return false
}

export interface LargeTextScreen {
  name: string
  path: string
  /** The browser's saved guest plan, for the design preview. */
  guest?: boolean
  /** Spanish, whose words are longer. */
  spanish?: boolean
  /** Brings the page to the state to check and returns an element that proves it. */
  reach: (page: Page) => Promise<Locator> | Locator
}

const button = (page: Page | Locator, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' })
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name })

async function manage(page: Page) {
  await button(page, 'Manage').click()
  return dialog(page, 'Manage activities')
}

async function edit(page: Page) {
  await button(await manage(page), 'Edit Running').click()
  return dialog(page, 'Edit activity')
}

async function chooseCity(page: Page) {
  await page.getByLabel('City or location').fill('Pasadena')
  await button(page, 'Go').click()
}

async function chooseSkin(page: Page) {
  await chooseCity(page)
  await expect(page.getByText('UV index right now in')).toBeVisible()
  await button(page, /Continue/).click()
  return page.getByRole('heading', { name: 'Your skin type' })
}

const title = (name: string | RegExp) => (page: Page) =>
  page.getByRole('heading', { level: 1, name })
const settings = (tab: string): LargeTextScreen => ({
  name: `settings-${tab}`,
  path: `/harness/?screen=settings&tab=${tab}`,
  reach: page => dialog(page, 'Settings'),
})

export const LARGE_TEXT_SCREENS: LargeTextScreen[] = [
  // The app
  {
    name: 'dashboard',
    path: '/harness/?screen=dashboard&scheduled=synced&events=sample',
    reach: async page => {
      // The last part to arrive.
      await expect(page.getByRole('heading', { name: 'Sunscreen timer' })).toBeVisible()
      return button(page, 'Manage')
    },
  },
  {
    name: 'dashboard-free',
    path: '/harness/?screen=dashboard&tier=free',
    reach: page => button(page, 'Manage'),
  },
  {
    name: 'calendar',
    path: '/harness/?screen=calendar&scheduled=synced',
    reach: page => page.getByTestId('calendar-grid'),
  },
  {
    name: 'calendar-window',
    path: '/harness/?screen=calendar',
    reach: async page => {
      await button(page, /^Running, Today/)
        .first()
        .click()
      return page.getByRole('dialog')
    },
  },
  {
    name: 'location-popover',
    path: '/harness/?screen=dashboard',
    reach: async page => {
      await button(page, /Los Angeles/).click()
      return page.getByRole('combobox', { name: 'Add a city' })
    },
  },
  {
    name: 'account-menu',
    path: '/harness/?screen=dashboard',
    reach: async page => {
      await button(page, 'Account menu').click()
      return page.getByRole('menu', { name: 'Account menu' })
    },
  },
  // Dialogs
  ...['general', 'alerts', 'appearance', 'activities', 'location', 'account'].map(settings),
  { name: 'pricing', path: '/harness/?screen=pricing', reach: page => dialog(page, 'Solara Pro') },
  {
    name: 'pricing-checkout',
    path: '/harness/?screen=pricing-checkout',
    reach: page => dialog(page, 'Solara Pro'),
  },
  { name: 'activity-manage', path: '/harness/?screen=dashboard', reach: manage },
  { name: 'activity-edit', path: '/harness/?screen=dashboard', reach: edit },
  {
    name: 'activity-icon',
    path: '/harness/?screen=dashboard',
    reach: async page => {
      await button(await edit(page), 'Change activity icon').click()
      return dialog(page, 'Choose an icon')
    },
  },
  {
    name: 'activity-add',
    path: '/harness/?screen=dashboard',
    reach: async page => {
      await button(page, '+ Add activity').click()
      return dialog(page, 'Add activity')
    },
  },
  {
    name: 'more-days',
    path: '/harness/?screen=dashboard',
    reach: async page => {
      await button(page, 'More days').click()
      return page.getByRole('dialog')
    },
  },
  {
    name: 'profiles',
    path: '/harness/?screen=dashboard',
    reach: async page => {
      await button(page, 'Profile: Me').click()
      return dialog(page, 'Profiles')
    },
  },
  {
    name: 'skin-quiz',
    path: '/harness/?screen=settings',
    reach: async page => {
      await button(page, /1-minute quiz/).click()
      return page.getByRole('dialog').last()
    },
  },
  {
    name: 'vitamin-d-log',
    path: '/harness/?screen=dashboard',
    reach: async page => {
      await button(page, /Vitamin D log/).click()
      return dialog(page, 'Vitamin D log')
    },
  },
  {
    name: 'vitamin-d-session',
    path: '/harness/?screen=dashboard',
    reach: async page => {
      await button(page, /Vitamin D log/).click()
      await button(page, 'Add a session').click()
      return dialog(page, 'Add a session')
    },
  },
  {
    name: 'scheduled-sheet',
    path: '/harness/?screen=calendar&scheduled=synced',
    reach: async page => {
      await button(page, /^Scheduled: Running, Today/).click()
      return page.getByRole('dialog')
    },
  },
  {
    name: 'calendar-guide',
    path: '/harness/?screen=dashboard&links=sample&subscriptions=on',
    reach: async page => {
      await button(page, 'Add a calendar from…').click()
      return page.getByTestId('add-calendar-guide')
    },
  },
  // Spanish
  {
    name: 'dashboard-es',
    path: '/harness/?screen=dashboard',
    spanish: true,
    reach: page => page.getByTestId('daily-briefing'),
  },
  {
    name: 'calendar-es',
    path: '/harness/?screen=calendar&scheduled=synced',
    spanish: true,
    reach: page => page.getByTestId('calendar-grid'),
  },
  {
    name: 'settings-es',
    path: '/harness/?screen=settings',
    spanish: true,
    reach: page => page.getByRole('dialog'),
  },
  {
    name: 'activity-edit-es',
    path: '/harness/?screen=dashboard',
    spanish: true,
    reach: async page => {
      await button(page, 'Administrar').click()
      await button(page.getByRole('dialog'), /^Editar/)
        .first()
        .click()
      return page.getByRole('dialog').last()
    },
  },
  {
    name: 'preview-dashboard-es',
    path: '/app/?preview=dashboard',
    guest: true,
    spanish: true,
    reach: page => page.getByTestId('right-now-uv'),
  },
  {
    name: 'signin',
    path: '/app/?signin',
    reach: page => page.getByRole('heading', { name: 'Sign in to Solara' }),
  },
  // Setup
  {
    name: 'setup-location',
    path: '/app/',
    reach: page => page.getByRole('heading', { name: 'Where are you?' }),
  },
  { name: 'setup-skin', path: '/app/', reach: chooseSkin },
  {
    name: 'setup-finish',
    path: '/app/',
    reach: async page => {
      await expect(await chooseSkin(page)).toBeVisible()
      await button(page, /Continue/).click()
      return page.getByRole('heading', { name: "You're all set" })
    },
  },
  // The unlisted design preview
  {
    name: 'preview-dashboard',
    path: '/app/?preview=dashboard',
    guest: true,
    reach: page => page.getByTestId('right-now-uv'),
  },
  {
    name: 'preview-setup',
    path: '/app/?preview=setup',
    reach: page => page.getByRole('progressbar', { name: 'Setup progress' }),
  },
  {
    name: 'preview-setup-skin',
    path: '/app/?preview=setup',
    reach: async page => {
      await chooseCity(page)
      return page.getByRole('heading', { name: 'Your skin type' })
    },
  },
  // Static pages
  { name: 'landing', path: '/', reach: title('Know when to go outside') },
  { name: 'landing-es', path: '/es/', reach: title(/./) },
  { name: 'cities', path: '/uv/', reach: title(/./) },
  { name: 'city', path: '/uv/austin/', reach: title(/./) },
  { name: 'privacy', path: '/privacy/', reach: title('Privacy Policy') },
  { name: 'terms', path: '/terms/', reach: title('Terms of Use') },
  { name: 'account-signed-out', path: '/account/', reach: title(/./) },
  { name: 'account', path: '/harness/account/?state=ready', reach: title(/./) },
  { name: 'not-found', path: '/no-such-page/', reach: title('Page not found') },
  {
    name: 'share',
    path: '/share/?a=Run&icon=%F0%9F%8F%83&city=Pasadena&region=California&from=7.5&to=8.5&uv=2.1&date=2026-06-16',
    reach: title('Run'),
  },
]

/** Opens the screen and waits until it shows. `preparePage` (capture.ts) comes first. */
export async function openLargeTextScreen(page: Page, screen: LargeTextScreen): Promise<void> {
  if (screen.guest)
    await page.addInitScript(plan => localStorage.setItem('solara_guest', plan), GUEST_PLAN)
  if (screen.spanish) await page.addInitScript(() => localStorage.setItem('solara_language', 'es'))
  await page.goto(screen.path)
  await expect(await screen.reach(page)).toBeVisible()
}
