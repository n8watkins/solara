'use client'
import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import type { User } from 'firebase/auth'
import { createAccountPrefs } from '@/lib/account-prefs'
import { requestPersistentStorage } from '@/lib/persistent-storage'
import { defaultPrefs } from '@/lib/local-prefs'
import type { UserPreferences, Location, SkinType } from '@/lib/types'
import { CITY_PARAM, cityParam, loadCityLocation } from '@/lib/city-preset'
import { devicePosition, positionErrorMessage } from '@/lib/device-position'
import { focusLost } from '@/lib/focus'
import { locationFromCoordinates } from '@/lib/geocoding'
import { sunPhaseAt } from '@solara/core'
import { isValidTimeZone } from '@/lib/time'
import {
  ONBOARDING_BACK,
  ONBOARDING_PROGRESS,
  fetchCurrentUV,
  type OnboardingStep,
} from '@/lib/onboarding'
import { useLookup } from '@/lib/use-lookup'
import { FinishStep, LocationStep, SkinStep, UVPreviewStep } from './OnboardingSteps'
import SolaraMark from './SolaraMark'
import m from '@/messages/setup'

interface Props {
  /** The signed-in account that has no saved plan yet, or null for a visitor. */
  user: User | null
  /**
   * The shorter setup (design preview, ROADMAP item 61): place, then skin type with none
   * chosen in advance, then the dashboard.
   */
  short?: boolean
  /**
   * Called once sign-in (or, when already signed in, account creation) has finished,
   * with the saved account document. The app shows whatever the account holds: an
   * account that already existed keeps its own plan.
   */
  onSignedIn: (account: UserPreferences | null) => void
  /** Called with the setup answers when a visitor starts without an account. */
  onStartAsGuest: (answers: UserPreferences) => void
}

/** A place setup has found, with the UV there right now. */
interface FoundPlace {
  location: Location
  /** Null when it did not load: it is a preview only, and setup moves on to skin type. */
  uv: number | null
  /** Whether the sun is up there; false for a place without a known zone. */
  sunUp: boolean
}

async function withCurrentUV(location: Location): Promise<FoundPlace> {
  const uv = await fetchCurrentUV(location).catch(() => null)
  const { timezone } = location
  const sunUp = isValidTimeZone(timezone) && sunPhaseAt(location, timezone, Date.now()) === 'up'
  return { location, uv, sunUp }
}

/** A city page's city, or null when it is unknown or the list cannot load. */
async function linkedCity(slug: string): Promise<FoundPlace | null> {
  const location = await loadCityLocation(slug).catch(() => null)
  return location && withCurrentUV(location)
}

/** Setup: location (with a live UV preview), skin type, then start as a guest or sign in. */
export default function Onboarding({ user, short = false, onSignedIn, onStartAsGuest }: Props) {
  // A city page's link (/app/?city=<slug>, lib/city-preset.ts) starts setup on that city.
  const [initialCity] = useState(() => cityParam(window.location.search))
  const [step, setStep] = useState<OnboardingStep>('location')
  const [cityInput, setCityInput] = useState<{ text: string; chosen: Location | null }>({
    text: '',
    chosen: null,
  })
  const [error, setError] = useState<string | null>(null)
  const [place, setPlace] = useState<FoundPlace | null>(null)
  const [skinType, setSkinType] = useState<SkinType | null>(short ? null : 'fair')
  const cardRef = useRef<HTMLDivElement>(null)
  const shownStep = useRef<OnboardingStep>(step)

  // The place asked for last, with its UV: both arrive together, so no step ever shows
  // one place with another's UV. A linked city is loading from the start.
  const lookup = useLookup<FoundPlace | null>({
    initial: initialCity ? () => linkedCity(initialCity) : null,
    onAnswer: found => {
      if (!found) return
      setPlace(found)
      setStep(short || found.uv === null ? 'skin' : 'uvpreview')
    },
    onError: reason => setError(positionErrorMessage(reason)),
  })

  // Read once: drop the link's city from the address so a reload starts setup afresh.
  useEffect(() => {
    if (!initialCity) return
    const url = new URL(window.location.href)
    url.searchParams.delete(CITY_PARAM)
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
  }, [initialCity])

  // The button that was pressed goes away with its step, so focus moves to the new
  // step's heading: a screen reader reads it, and Tab goes on from there.
  useEffect(() => {
    if (shownStep.current === step) return
    shownStep.current = step
    if (focusLost()) cardRef.current?.querySelector('h1')?.focus()
  }, [step])

  const answers: UserPreferences | null =
    place && skinType
      ? { ...defaultPrefs(place.location), skinType, onboardingComplete: true }
      : null

  /** Something else is typed or searched for: what was asked before no longer counts. */
  function startOver() {
    lookup.drop()
    setError(null)
  }

  function geolocate() {
    setError(null)
    lookup.start(async () => {
      const here = await devicePosition()
      return withCurrentUV(await locationFromCoordinates(here.lat, here.lon))
    })
  }

  function startAsGuest(answered: UserPreferences) {
    // Asks the browser to keep the guest plan (REVIEW10 VERIFY10 N4).
    void requestPersistentStorage()
    onStartAsGuest({ ...answered, tier: 'anonymous' })
  }

  const steps = short ? 2 : 3
  const progress = ONBOARDING_PROGRESS[step]
  const back = ONBOARDING_BACK[step]
  const goBack = back ? () => setStep(back) : undefined

  return (
    // The card hugs its content and sits in the middle of the screen, except for the
    // location step on phones, which stays near the top where the keyboard opens.
    <main
      className={clsx(
        'flex min-h-dvh flex-col bg-surface px-4 py-8 sm:justify-center sm:py-10',
        step === 'location' ? 'pt-[max(20px,5vh)]' : 'justify-center',
      )}
    >
      <div className="mx-auto w-full max-w-[460px]">
        <div className="flex flex-col items-center pb-4">
          {/* A full page load on purpose: the landing page is static HTML with no app
              code, and next/link would add its router to every guest's first load. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a
            href="/"
            className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-[17px] font-bold text-ink no-underline"
          >
            <SolaraMark size={22} />
            Solara
          </a>
          <div
            role="progressbar"
            aria-label={m.setupProgress}
            aria-valuemin={1}
            aria-valuemax={steps}
            aria-valuenow={progress}
            aria-valuetext={m.stepOf(progress, steps)}
            className="mt-2.5 flex justify-center gap-1.5"
          >
            {[1, 2, 3].slice(0, steps).map(i => (
              <div
                key={i}
                className={clsx(
                  'h-1 w-[26px] rounded-[2px]',
                  // Forced colors drop these fills: the steps to come are hollow there.
                  i <= progress
                    ? 'bg-accent forced-colors:bg-[Highlight]'
                    : 'bg-ink-3/35 forced-colors:border',
                )}
              />
            ))}
          </div>
        </div>

        <div ref={cardRef} className="card sm:px-7 sm:py-6">
          {step === 'location' && (
            <LocationStep
              city={cityInput.text}
              chosen={cityInput.chosen}
              onCityChange={text => {
                startOver()
                setCityInput({ text, chosen: null })
              }}
              onSearch={startOver}
              onSelectPlace={chosen => {
                setCityInput(input => ({ ...input, chosen }))
                lookup.start(() => withCurrentUV(chosen))
              }}
              onMiss={reason =>
                setError(reason === 'none' ? m.cityNotFoundSpelling : m.placeSearchDown)
              }
              onGeolocate={geolocate}
              loading={lookup.waiting}
              error={error}
            />
          )}
          {step === 'uvpreview' && place && place.uv !== null && (
            <UVPreviewStep
              uv={place.uv}
              place={place.location}
              sunUp={place.sunUp}
              onContinue={() => setStep('skin')}
              onBack={goBack}
            />
          )}
          {step === 'skin' && (
            <SkinStep
              value={skinType}
              uvNow={place?.uv}
              onChange={setSkinType}
              last={short}
              onContinue={() => (short && answers ? startAsGuest(answers) : setStep('finish'))}
              onBack={goBack}
            />
          )}
          {step === 'finish' && answers && (
            <FinishStep
              user={user}
              answers={answers}
              forecastKnown={typeof place?.uv === 'number'}
              onStartAsGuest={() => startAsGuest(answers)}
              onCreateAccount={async signedInUser =>
                onSignedIn(await createAccountPrefs(signedInUser.uid, answers))
              }
              onSignedIn={onSignedIn}
              onBack={goBack}
            />
          )}
        </div>
      </div>
    </main>
  )
}
