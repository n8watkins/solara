import { expect, test, type Page } from '@playwright/test'
import { startClock } from '../harness/clock'
import { buildRawForecast } from '../harness/fixtures'

// Place lookups that answer late, or never (ROADMAP item 63): only the place asked for last
// counts, in setup, in the header's place menu and in Settings, so a slow answer never
// replaces a newer choice or brings back an older plan.

const CITIES = [
  {
    name: 'Lima',
    admin1: 'Lima region',
    country: 'Peru',
    latitude: -12.05,
    longitude: -77.04,
    timezone: 'America/Lima',
    population: 10_000_000,
  },
  {
    name: 'Oslo',
    admin1: 'Oslo',
    country: 'Norway',
    latitude: 59.91,
    longitude: 10.75,
    timezone: 'Europe/Oslo',
    population: 700_000,
  },
  {
    name: 'Springfield',
    admin1: 'Missouri',
    country: 'United States',
    latitude: 37.22,
    longitude: -93.3,
    timezone: 'America/Chicago',
    population: 169_000,
  },
  {
    name: 'Springfield',
    admin1: 'Oregon',
    country: 'United States',
    latitude: 44.05,
    longitude: -123.02,
    timezone: 'America/Los_Angeles',
    population: 62_000,
  },
]

const LOS_ANGELES = {
  lat: 34.05,
  lon: -118.24,
  city: 'Los Angeles',
  region: 'California',
  timezone: 'America/Los_Angeles',
}

/** Something that waits until the test says otherwise. */
function gate() {
  let open = () => {}
  const opened = new Promise<void>(resolve => {
    open = resolve
  })
  return { open, opened }
}

/**
 * Answers place searches from CITIES, and the search for Oslo only once `answerOslo` is
 * called: it returns when the page has had the answer and the time to act on it.
 */
async function fakePlaces(page: Page) {
  const oslo = gate()
  await page.route('https://geocoding-api.open-meteo.com/**', async route => {
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    if (name === 'Oslo') await oslo.opened
    await route.fulfill({ json: { results: CITIES.filter(city => city.name.startsWith(name)) } })
  })
  return async function answerOslo() {
    const answered = page.waitForResponse(/geocoding-api\.open-meteo\.com.*name=Oslo/)
    oslo.open()
    await (await answered).finished()
    await page.waitForTimeout(500)
  }
}

/** Geolocation that answers only when the returned function is called (or never). */
async function slowPosition(page: Page) {
  await page.addInitScript(() => {
    navigator.geolocation.getCurrentPosition = success => {
      Object.assign(window, {
        answerPosition: () =>
          success({ coords: { latitude: 48.86, longitude: 2.35 } } as GeolocationPosition),
      })
    }
  })
  await page.route('https://nominatim.openstreetmap.org/**', route =>
    route.fulfill({ json: { address: { city: 'Paris', state: 'Ile-de-France' } } }),
  )
  return async function answerPosition() {
    await page.evaluate(() =>
      (window as unknown as { answerPosition: () => void }).answerPosition(),
    )
    await page.waitForTimeout(500)
  }
}

async function openSetup(page: Page, path = '/app/') {
  await page.goto(path)
  await page.getByRole('button', { name: 'Not now' }).click()
  return page.getByRole('combobox', { name: 'City or location' })
}

/** From the UV step to the dashboard. */
async function finishSetup(page: Page) {
  await page.getByRole('button', { name: /Continue/ }).click()
  await page.getByRole('button', { name: /Continue/ }).click()
  await page.getByRole('button', { name: /See today's plan/ }).click()
}

async function openAsGuest(page: Page) {
  await page.addInitScript(location => {
    localStorage.setItem('solara.analytics-consent.v1', 'declined')
    if (localStorage.getItem('solara_guest')) return
    localStorage.setItem(
      'solara_guest',
      JSON.stringify({
        prefs: { location, skinType: 'fair', activities: [], onboardingComplete: true },
        since: '2026-06-15',
      }),
    )
  }, LOS_ANGELES)
  await page.goto('/app/')
  await expect(page.getByRole('toolbar', { name: 'UV forecast by hour' })).toBeVisible()
}

/** The guest plan this browser holds. */
const savedPlan = (page: Page) =>
  page.evaluate(() => {
    const { prefs } = JSON.parse(localStorage.getItem('solara_guest')!) as {
      prefs: {
        skinType: string
        location: { city: string; region: string }
        savedLocations?: { city: string }[]
      }
    }
    return {
      skin: prefs.skinType,
      home: prefs.location.city,
      saved: (prefs.savedLocations ?? []).map(place => place.city),
    }
  })

test.beforeEach(async ({ page }) => {
  await startClock(page)
  await page.route('https://api.open-meteo.com/**', route =>
    route.fulfill({ json: buildRawForecast() }),
  )
})

test('setup: a slow typed search does not replace the city picked after it', async ({ page }) => {
  const answerOslo = await fakePlaces(page)
  const field = await openSetup(page)
  await field.fill('Oslo')
  await field.press('Enter')
  await field.fill('Lima')
  await page.getByRole('option', { name: /Lima/ }).click()
  await expect(page.getByRole('heading', { name: /UV index right now in/ })).toContainText('Lima')

  await answerOslo()
  await expect(page.getByRole('heading', { name: /UV index right now in/ })).toContainText('Lima')
  await finishSetup(page)
  await expect(page.getByTestId('header-place-name')).toHaveText('Lima')
  expect(await savedPlan(page)).toMatchObject({ home: 'Lima' })
})

test("setup: a city page's slow link does not replace a city picked meanwhile", async ({
  page,
}) => {
  await fakePlaces(page)
  // The link's city list is a script of its own, held here until Lima is picked.
  const list = gate()
  const held: string[] = []
  await page.route(/\/_next\/static\/.*\.js$/, async route => {
    const response = await route.fetch()
    if ((await response.text()).includes('los-angeles')) {
      held.push(route.request().url())
      await list.opened
    }
    await route.fulfill({ response })
  })
  const field = await openSetup(page, '/app/?city=tokyo')
  await expect.poll(() => held.length).toBe(1)
  await field.fill('Lima')
  await page.getByRole('option', { name: /Lima/ }).click()
  await expect(page.getByRole('heading', { name: /UV index right now in/ })).toContainText('Lima')

  const loaded = page.waitForResponse(held[0]!)
  list.open()
  await (await loaded).finished()
  await page.waitForTimeout(500)
  await finishSetup(page)
  await expect(page.getByTestId('header-place-name')).toHaveText('Lima')
  // Scripts fetched ahead may still be on their way through the route above.
  await page.unrouteAll({ behavior: 'ignoreErrors' })
})

test('setup: a city can be typed while "Use my location" is still waiting', async ({ page }) => {
  // As when the browser's own question goes unanswered.
  const answerPosition = await slowPosition(page)
  await fakePlaces(page)
  const field = await openSetup(page)
  await page.getByRole('button', { name: 'Use my location' }).click()
  await expect(page.getByRole('button', { name: 'Detecting…' })).toBeDisabled()
  await field.fill('Lima')
  // The answer still waited for no longer counts, so the button can be used again.
  await expect(page.getByRole('button', { name: 'Use my location' })).toBeEnabled({ timeout: 2000 })
  await page.getByRole('button', { name: 'Go', exact: true }).click()
  await answerPosition()
  await expect(page.getByRole('heading', { name: /UV index right now in/ })).toContainText('Lima')
})

test('setup: Back and Go keep the town that was picked, and its region shows', async ({ page }) => {
  await fakePlaces(page)
  const field = await openSetup(page)
  await field.fill('Springfield')
  // Not the first suggestion: a bigger town has the same name.
  await expect(page.getByRole('option').first()).toHaveText(/Missouri/)
  await page.getByRole('option', { name: /Oregon/ }).click()
  const place = page.getByRole('heading', { name: /UV index right now in/ })
  await expect(place).toContainText('Springfield')
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(field).toHaveValue('Springfield')
  await page.getByRole('button', { name: 'Go', exact: true }).click()
  await expect(place).toContainText('Springfield, Oregon')

  // Typing the name again asks for it afresh: the best match is the bigger town.
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await field.fill('')
  await field.fill('Springfield')
  await page.getByRole('button', { name: 'Go', exact: true }).click()
  await expect(place).toContainText('Springfield, Missouri')
})

test('setup: a place search that never answers says so', async ({ page }) => {
  // The limit itself is lib/geocoding.ts's; here it only passes sooner.
  await page.addInitScript(() => {
    AbortSignal.timeout = () => {
      const limit = new AbortController()
      setTimeout(() => limit.abort(new DOMException('Timed out', 'TimeoutError')), 1500)
      return limit.signal
    }
  })
  await fakePlaces(page)
  const field = await openSetup(page)
  await field.fill('Oslo')
  await field.press('Enter')
  await expect(page.getByRole('button', { name: 'Searching…' })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Searching…' })).toBeAttached()
  await expect(page.locator('p[role="alert"]')).toHaveText(
    "Place search isn't answering right now. Try again in a moment, or use your location.",
  )
  await expect(page.getByText('Searching…')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Go', exact: true })).toBeVisible()
})

test('setup: pressing "Go" again starts no wait over', async ({ page }) => {
  const answerOslo = await fakePlaces(page)
  const uv = gate()
  await page.route('https://api.open-meteo.com/**', async route => {
    await uv.opened
    await route.fulfill({ json: buildRawForecast() })
  })
  const asked = { search: 0, uv: 0 }
  page.on('request', request => {
    if (request.url().includes('name=Oslo')) asked.search += 1
    if (request.url().includes('current=uv_index')) asked.uv += 1
  })
  const field = await openSetup(page)
  const pressAgain = async (name: string) => {
    await field.press('Enter')
    await page.getByRole('button', { name, exact: true }).click()
    await page.getByRole('button', { name, exact: true }).press('Enter')
    await page.waitForTimeout(400)
  }
  await field.fill('Oslo')
  await field.press('Enter')
  await expect(page.getByRole('button', { name: 'Searching…' })).toBeVisible()
  await page.waitForTimeout(400)
  const searches = asked.search
  await pressAgain('Searching…')
  expect(asked.search).toBe(searches)

  // Then the UV there is on its way, and the picked town stays the one asked for.
  await answerOslo()
  await expect.poll(() => asked.uv).toBe(1)
  await pressAgain('Go')
  expect(asked).toEqual({ search: searches, uv: 1 })
  uv.open()
  await expect(page.getByRole('heading', { name: /UV index right now in/ })).toContainText('Oslo')
})

test('the place menu: closing it forgets its search, and later changes stay', async ({ page }) => {
  const answerOslo = await fakePlaces(page)
  await openAsGuest(page)
  const place = page.getByTestId('header-place-name')
  await place.click()
  const search = page.getByRole('combobox', { name: 'Add a city' })
  await search.fill('Oslo')
  await search.press('Enter')
  await expect(async () => {
    await page.keyboard.press('Escape')
    await expect(search).toHaveCount(0, { timeout: 100 })
  }).toPass()

  await page.getByTestId('burn-metric').getByRole('button', { name: 'Edit skin type' }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await settings.getByLabel('Skin type').selectOption('very-fair')
  await settings.getByRole('button', { name: 'Save settings' }).click()
  await expect(settings).toHaveCount(0)

  await answerOslo()
  await expect(place).toHaveText('Los Angeles')
  expect(await savedPlan(page)).toEqual({ skin: 'very-fair', home: 'Los Angeles', saved: [] })
})

test('the place menu: closing it forgets "Use my location" too', async ({ page }) => {
  const answerPosition = await slowPosition(page)
  await openAsGuest(page)
  const place = page.getByTestId('header-place-name')
  await place.click()
  const menu = page.getByRole('dialog', { name: 'Places' })
  await menu.getByRole('button', { name: 'Use my location' }).click()
  await expect(menu.getByRole('button', { name: 'Detecting…' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)

  await answerPosition()
  await expect(place).toHaveText('Los Angeles')
  expect(await savedPlan(page)).toEqual({ skin: 'fair', home: 'Los Angeles', saved: [] })
})

test('Settings: a slow search does not replace the city picked after it', async ({ page }) => {
  const answerOslo = await fakePlaces(page)
  await openAsGuest(page)
  await page.getByRole('banner').getByRole('button', { name: 'Settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  await settings.getByRole('tab', { name: 'Location' }).click()
  const search = settings.getByRole('combobox')
  await search.fill('Oslo')
  await search.press('Enter')
  await search.fill('Lima')
  await settings.getByRole('option', { name: /Lima/ }).click()
  await answerOslo()
  await settings.getByRole('button', { name: 'Save settings' }).click()
  await expect(settings).toHaveCount(0)
  expect(await savedPlan(page)).toMatchObject({ home: 'Lima' })
})

test('Settings: a place asked for still arrives with another tab open', async ({ page }) => {
  const answerPosition = await slowPosition(page)
  const answerOslo = await fakePlaces(page)
  await openAsGuest(page)
  await page.getByRole('banner').getByRole('button', { name: 'Settings' }).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  const open = (name: string) => settings.getByRole('tab', { name }).click()

  await open('Location')
  await settings.getByRole('button', { name: 'Use current location' }).click()
  await open('Display')
  await expect(settings.getByRole('combobox', { name: 'Search a city' })).toHaveCount(0)
  await answerPosition()
  await open('Location')
  await expect(settings.getByText('Paris, Ile-de-France')).toBeVisible()

  await settings.getByRole('combobox', { name: 'Search a city' }).fill('Oslo')
  await settings.getByRole('combobox', { name: 'Search a city' }).press('Enter')
  await open('Display')
  await answerOslo()
  await settings.getByRole('button', { name: 'Save settings' }).click()
  await expect(settings).toHaveCount(0)
  expect(await savedPlan(page)).toMatchObject({ home: 'Oslo' })
})
