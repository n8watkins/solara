import { expect, test, type Page } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('https://geocoding-api.open-meteo.com/**', async route => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        results: [
          {
            name: 'Pasadena',
            admin1: 'California',
            country: 'United States',
            latitude: 34.1478,
            longitude: -118.1445,
          },
        ],
      }),
    })
  })

  await page.route('https://api.open-meteo.com/**', async route => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ current: { uv_index: 3.2 } }),
    })
  })
})

test('starts setup in the app without credentials', async ({ page }) => {
  await page.goto('/app/')

  await expect(page).toHaveTitle(/Solara/)
  await expect(page.getByRole('heading', { name: 'Where are you?' })).toBeVisible()
  await expect(page.locator('[data-nextjs-dialog]')).toHaveCount(0)
})

test('completes setup up to the start choice', async ({ page }) => {
  await page.goto('/app/')
  await page.getByRole('button', { name: 'Not now' }).click()

  await expect(page.getByRole('heading', { name: 'Where are you?' })).toBeVisible()
  await expect(page.getByRole('progressbar', { name: 'Setup progress' })).toHaveAttribute(
    'aria-valuetext',
    'Step 1 of 3',
  )
  await page.getByLabel('City or location').fill('Pasadena')
  await page.getByRole('button', { name: 'Go' }).click()

  await expect(page.getByText('UV index right now in')).toBeVisible()
  await expect(page.getByText('Pasadena, California', { exact: true })).toBeVisible()
  await expect(page.getByText('3.2', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Continue/ }).click()

  await expect(page.getByRole('heading', { name: 'Your skin type' })).toBeVisible()
  // The skin type step says its estimates are not medical advice, and who should ask.
  await expect(page.getByTestId('skin-not-medical')).toHaveText(
    'Estimates for planning, not medical advice. If you have a medical condition, take a medicine that makes you more sensitive to the sun, are pregnant, or are worried about your skin or vitamin D, ask a health professional.',
  )
  await page.getByRole('button', { name: /Olive/ }).click()
  await expect(page.getByRole('button', { name: /Olive/ })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: /Continue/ }).click()

  await expect(page.getByRole('heading', { name: "You're all set" })).toBeVisible()
  await expect(page.getByRole('progressbar', { name: 'Setup progress' })).toHaveAttribute(
    'aria-valuetext',
    'Step 3 of 3',
  )
  // Without a Firebase project there is no sign-in, only the guest start.
  await expect(page.getByRole('button', { name: 'Continue with Google' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /See today's plan/ })).toBeVisible()

  // Back on every step after the first.
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your skin type' })).toBeVisible()
  await expect(page.getByRole('button', { name: /Olive/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-nextjs-dialog]')).toHaveCount(0)
})

test('the optional skin type quiz suggests a type, and setup never needs it', async ({ page }) => {
  await page.goto('/app/')
  await page.getByRole('button', { name: 'Not now' }).click()
  await page.getByLabel('City or location').fill('Pasadena')
  await page.getByRole('button', { name: 'Go' }).click()
  await page.getByRole('button', { name: /Continue/ }).click()
  await expect(page.getByRole('heading', { name: 'Your skin type' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^Fair · Type II/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  // Closing the quiz changes nothing.
  await page.getByRole('button', { name: 'Not sure? Answer 5 quick questions' }).click()
  let quiz = page.getByRole('dialog', { name: 'Find your skin type' })
  await expect(quiz).toBeVisible()
  await quiz.getByRole('button', { name: 'Cancel' }).click()
  await expect(quiz).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Fair/ })).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Not sure? Answer 5 quick questions' }).click()
  quiz = page.getByRole('dialog', { name: 'Find your skin type' })
  await expect(quiz.getByRole('button', { name: 'Use this type' })).toBeDisabled()
  await quiz
    .getByRole('group', { name: /What color is your skin/ })
    .getByLabel('Light brown')
    .check()
  await quiz
    .getByRole('group', { name: /freckles/ })
    .getByLabel('None')
    .check()
  await quiz
    .getByRole('group', { name: /too long/ })
    .getByLabel('Rarely a burn')
    .check()
  await expect(quiz.getByRole('status')).toHaveText('3 of 5 answered.')
  await quiz
    .getByRole('group', { name: /How much do you tan/ })
    .getByLabel('I tan very easily')
    .check()
  await quiz
    .getByRole('group', { name: /your face/ })
    .getByLabel('Very resistant')
    .check()
  // 3 + 4 + 3 + 3 + 3 = 16 of 20, 32 on the full questionnaire: types V-VI.
  await expect(quiz.getByRole('status')).toHaveText('Your answers suggest Type V-VI, Dark.')
  await quiz.getByRole('button', { name: 'Use Dark' }).click()
  await expect(quiz).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Dark · Type V-VI/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('announces location errors and exposes utility landmarks', async ({ page }) => {
  await page.unroute('https://geocoding-api.open-meteo.com/**')
  await page.route('https://geocoding-api.open-meteo.com/**', async route => {
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ results: [] }) })
  })

  await page.goto('/app/')
  await page.getByRole('button', { name: 'Not now' }).click()
  await page.getByLabel('City or location').fill('Not a real city')
  await page.getByRole('button', { name: 'Go' }).click()
  await expect(page.locator('p[role="alert"]')).toHaveText(
    'City not found. Try a different spelling.',
  )

  await page.goto('/account/')
  await expect(page.getByRole('main')).toBeVisible()

  await page.goto('/privacy/')
  await expect(page.getByRole('main')).toBeVisible()
})

test('says why "Use my location" failed', async ({ page }) => {
  // Playwright grants no permissions, so the browser denies geolocation.
  await page.goto('/app/')
  await page.getByRole('button', { name: 'Not now' }).click()
  await page.getByRole('button', { name: /Use my location/ }).click()
  await expect(page.locator('p[role="alert"]')).toHaveText(
    'Location access is turned off for this site. Allow it in your browser, or type a city.',
  )
})

// A person who declines location access types a town and picks it from suggestions.
// The geocoder is faked and records what it is asked.
const PASADENAS = [
  {
    name: 'Pasadena',
    admin1: 'California',
    country: 'United States',
    latitude: 34.1478,
    longitude: -118.1445,
  },
  {
    name: 'Pasadena',
    admin1: 'Texas',
    country: 'United States',
    latitude: 29.6911,
    longitude: -95.2091,
  },
]

async function fakePlaceSearch(page: Page) {
  const searches: string[] = []
  await page.unroute('https://geocoding-api.open-meteo.com/**')
  await page.route('https://geocoding-api.open-meteo.com/**', async route => {
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    searches.push(name)
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ results: name.toLowerCase().startsWith('pas') ? PASADENAS : [] }),
    })
  })
  return searches
}

test('suggests places while typing and picks one with the keyboard', async ({ page }) => {
  const searches = await fakePlaceSearch(page)
  const forecasts: URL[] = []
  page.on('request', request => {
    if (request.url().startsWith('https://api.open-meteo.com/'))
      forecasts.push(new URL(request.url()))
  })

  await page.goto('/app/')
  await page.getByRole('button', { name: 'Not now' }).click()
  const field = page.getByRole('combobox', { name: 'City or location' })
  await expect(field).toHaveAttribute('aria-expanded', 'false')
  await field.pressSequentially('Pasa', { delay: 40 })

  const list = page.getByRole('listbox', { name: 'Suggested places' })
  await expect(list.getByRole('option')).toHaveCount(2)
  await expect(
    list.getByRole('option', { name: 'Pasadena California, United States' }),
  ).toBeVisible()
  await expect(list.getByRole('option', { name: 'Pasadena Texas, United States' })).toBeVisible()
  await expect(field).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('status').filter({ hasText: '2 suggestions' })).toBeAttached()
  // Typing is debounced: one search for the whole word, not one per letter.
  expect(searches).toEqual(['Pasa'])

  // Down, down, up, down: the highlight wraps and follows the arrows.
  await field.press('ArrowDown')
  await field.press('ArrowDown')
  await field.press('ArrowDown')
  await field.press('ArrowUp')
  const texas = list.getByRole('option', { name: 'Pasadena Texas, United States' })
  await expect(texas).toHaveAttribute('aria-selected', 'true')
  await expect(field).toHaveAttribute('aria-activedescendant', (await texas.getAttribute('id'))!)
  await expect(field).toBeFocused()

  await field.press('Enter')
  await expect(page.getByText('UV index right now in')).toBeVisible()
  await expect(page.getByText('Pasadena, Texas', { exact: true })).toBeVisible()
  // The chosen town's coordinates, rounded to 2 decimals, are what leaves the device.
  expect(forecasts.at(-1)?.searchParams.get('latitude')).toBe('29.69')
  expect(forecasts.at(-1)?.searchParams.get('longitude')).toBe('-95.21')
  // The pick came from the suggestions: no second search.
  expect(searches).toEqual(['Pasa'])
})

test('Escape closes the suggestions and a click picks one', async ({ page }) => {
  await fakePlaceSearch(page)
  await page.goto('/app/')
  await page.getByRole('button', { name: 'Not now' }).click()
  const field = page.getByRole('combobox', { name: 'City or location' })
  await field.fill('Pasadena')
  const list = page.getByRole('listbox', { name: 'Suggested places' })
  await expect(list.getByRole('option')).toHaveCount(2)

  await field.press('Escape')
  await expect(list).toBeHidden()
  await expect(field).toHaveAttribute('aria-expanded', 'false')
  await expect(field).toHaveValue('Pasadena')

  await field.press('ArrowDown')
  await expect(list).toBeVisible()
  await list.getByRole('option', { name: 'Pasadena California, United States' }).click()
  await expect(page.getByText('UV index right now in')).toBeVisible()
})

test('says when no place matches what was typed', async ({ page }) => {
  const searches = await fakePlaceSearch(page)
  await page.goto('/app/')
  await page.getByRole('button', { name: 'Not now' }).click()
  const field = page.getByRole('combobox', { name: 'City or location' })
  await field.fill('Zzyzx')

  await expect(page.getByText('No places match “Zzyzx”.')).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'No places match' })).toBeAttached()
  await expect(page.getByRole('option')).toHaveCount(0)
  await expect(field).toHaveAttribute('aria-expanded', 'false')

  // Enter has nothing to pick, so it says so; the answer comes from the cache.
  await field.press('Enter')
  await expect(page.locator('p[role="alert"]')).toHaveText(
    'City not found. Try a different spelling.',
  )
  expect(searches).toEqual(['Zzyzx'])
})

/** Two cities whose forecast each test answers as it needs. */
async function twoCities(page: Page) {
  const city = (name: string, latitude: number) => ({
    name,
    country: 'Testland',
    latitude,
    longitude: 10,
  })
  await page.unroute('https://geocoding-api.open-meteo.com/**')
  await page.route('https://geocoding-api.open-meteo.com/**', async route => {
    const name = new URL(route.request().url()).searchParams.get('name') ?? ''
    await route.fulfill({
      json: { results: [name.startsWith('Osl') ? city('Oslo', 59.91) : city('Lima', -12.05)] },
    })
  })
}

test("a new city never shows the last city's UV when its own cannot load", async ({ page }) => {
  await twoCities(page)
  await page.unroute('https://api.open-meteo.com/**')
  await page.route('https://api.open-meteo.com/**', route =>
    new URL(route.request().url()).searchParams.get('latitude')?.startsWith('59')
      ? route.fulfill({ status: 503 })
      : route.fulfill({ json: { current: { uv_index: 7 } } }),
  )
  await page.goto('/app/')
  await page.getByRole('button', { name: 'Not now' }).click()
  const field = page.getByLabel('City or location')
  await field.fill('Lima')
  await page.getByRole('button', { name: 'Go' }).click()
  await expect(page.getByText('7.0', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()

  await field.fill('Oslo')
  await page.getByRole('button', { name: 'Go' }).click()
  await expect(page.getByRole('heading', { name: 'Your skin type' })).toBeVisible()
  await expect(page.getByTestId('skin-burn-note')).toHaveText(
    'Times are rough minutes to a burn without sunscreen at UV 10.0 (very high).',
  )
  // Nor does the last step promise today's windows without a forecast.
  await page.getByRole('button', { name: /Continue/ }).click()
  await expect(
    page.getByText("The forecast didn't load just now. Solara tries again when your plan opens."),
  ).toBeVisible()
  await expect(page.getByText("See today's lower-UV windows now.")).toHaveCount(0)
})

test('a slow "Use my location" does not replace a city picked meanwhile', async ({ page }) => {
  await twoCities(page)
  await page.addInitScript(() => {
    // Answers only when the test says so.
    navigator.geolocation.getCurrentPosition = success => {
      Object.assign(window, {
        answerLocation: () =>
          success({ coords: { latitude: 1, longitude: 2 } } as GeolocationPosition),
      })
    }
  })
  await page.route('https://nominatim.openstreetmap.org/**', route =>
    route.fulfill({ json: { address: { city: 'Elsewhere' } } }),
  )
  await page.goto('/app/')
  await page.getByRole('button', { name: 'Not now' }).click()
  await page.getByRole('button', { name: 'Use my location' }).click()
  await page.getByLabel('City or location').fill('Lima')
  await page.getByRole('option', { name: /Lima/ }).click()
  await expect(page.getByText('Lima, Testland', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Continue/ }).click()
  await page.evaluate(() => (window as unknown as { answerLocation: () => void }).answerLocation())
  await page.waitForTimeout(500)
  await expect(page.getByRole('heading', { name: 'Your skin type' })).toBeVisible()
  await page.getByRole('button', { name: /Continue/ }).click()
  await page.getByRole('button', { name: /See today's plan/ }).click()
  await expect(page.getByRole('banner').getByText('Lima')).toBeVisible()
})

test('each setup step, and the dashboard after it, takes the focus', async ({ page }) => {
  // Short enough that the last step's button is only reached by scrolling.
  await page.setViewportSize({ width: 320, height: 400 })
  await page.goto('/app/')
  await page.getByRole('button', { name: 'Not now' }).click()
  await page.getByLabel('City or location').fill('Pasadena')
  await page.getByRole('button', { name: 'Go' }).click()
  await expect(page.getByRole('heading', { name: /UV index right now in/ })).toBeFocused()
  await page.getByRole('button', { name: /Continue/ }).click()
  await expect(page.getByRole('heading', { name: 'Your skin type' })).toBeFocused()
  await page.getByRole('button', { name: /Continue/ }).click()
  await expect(page.getByRole('heading', { name: "You're all set" })).toBeFocused()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your skin type' })).toBeFocused()
  await page.getByRole('button', { name: /Continue/ }).click()
  await page.getByRole('button', { name: /See today's plan/ }).click()
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

test('a new setup step leaves the focus on the analytics question', async ({ page }) => {
  let answer = () => {}
  const answered = new Promise<void>(resolve => {
    answer = resolve
  })
  await page.unroute('https://api.open-meteo.com/**')
  await page.route('https://api.open-meteo.com/**', async route => {
    await answered
    await route.fulfill({ json: { current: { uv_index: 3.2 } } })
  })
  await page.goto('/app/')
  await page.getByLabel('City or location').fill('Pasadena')
  await page.getByRole('button', { name: 'Go' }).click()
  await expect(page.getByRole('button', { name: 'Detecting…' })).toBeVisible()
  // Someone reads the question at the bottom while the forecast loads.
  const notNow = page.getByRole('button', { name: 'Not now' })
  await notNow.focus()
  answer()
  await expect(page.getByRole('heading', { name: /UV index right now in/ })).toBeVisible()
  await expect(notNow).toBeFocused()
})

test('forced colors still show the chosen skin type and the progress', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  await page.goto('/app/')
  await page.getByRole('button', { name: 'Not now' }).click()
  await page.getByLabel('City or location').fill('Pasadena')
  await page.getByRole('button', { name: 'Go' }).click()
  await page.getByRole('button', { name: /Continue/ }).click()

  // A frame over the chosen type (app/globals.css), which moves nothing.
  const framed = () =>
    page
      .locator('button[aria-pressed]')
      .evaluateAll(types => types.map(el => getComputedStyle(el, '::after').content !== 'none'))
  const tops = () =>
    page
      .locator('button[aria-pressed]')
      .evaluateAll(types => types.map(el => el.getBoundingClientRect().top))
  await expect.poll(framed).toEqual([false, true, false, false, false])
  const before = await tops()
  await page.getByRole('button', { name: /^Medium/ }).click()
  await expect.poll(framed).toEqual([false, false, true, false, false])
  expect(await tops()).toEqual(before)

  // The steps done are filled, and the one to come is hollow.
  const steps = await page
    .getByRole('progressbar')
    .locator('div')
    .evaluateAll(els =>
      els.map(el => {
        const { backgroundColor, borderTopWidth } = getComputedStyle(el)
        return { fill: backgroundColor, edge: borderTopWidth }
      }),
    )
  expect(steps[0]).toEqual(steps[1])
  expect(steps[1]!.edge).toBe('0px')
  expect(steps[2]!.edge).toBe('1px')
  expect(steps[2]!.fill).not.toBe(steps[1]!.fill)
})
