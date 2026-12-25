'use client'
// The four setup steps that components/Onboarding.tsx shows inside its card. The
// card hugs each step: content first, then the primary action right below it, then
// Back, so no step floats in empty space on a tall phone or a wide screen.
import { ArrowLeft, ArrowRight, MapPin, Moon } from 'lucide-react'
import { useRef, useState } from 'react'
import clsx from 'clsx'
import type { User } from 'firebase/auth'
import { SKIN_OPTIONS, setupBurnMinutes, setupBurnNote, setupBurnUV } from '@/lib/onboarding'
import SkinSwatch from './SkinSwatch'
import { formatDuration } from '@solara/core/duration'
import { TIER_LIMITS } from '@solara/core/tiers'
import { firebaseEnabled } from '@/lib/firebase'
import type { Location, SkinType, UserPreferences } from '@/lib/types'
import { formatUV, uvBand, uvLabel, type UVBand } from '@/lib/weather'
import DataAttribution from './DataAttribution'
import GoogleSignInButton from './GoogleSignInButton'
import PlaceSearch, { type PlaceSearchMiss } from './PlaceSearch'
import { SkinTypeQuiz } from './deferred'
import m from '@/messages/setup'
import app from '@/messages/app'

const PRIMARY = 'btn btn-primary w-full justify-center p-[13px] text-14 font-semibold'
const HEADING = 'text-20 leading-tight font-[650] text-ink outline-none'
const LEAD = 'text-14 leading-normal text-ink-2'

function BackButton({ onBack }: { onBack?: () => void }) {
  if (!onBack) return null
  return (
    <button
      type="button"
      className="btn btn-ghost mt-2 w-full justify-center text-13 text-ink-3"
      onClick={onBack}
    >
      <ArrowLeft size={15} /> {m.back}
    </button>
  )
}

/** Fills from the app's one UV palette (--color-uv-* in app/globals.css). */
const UV_FILL: Record<UVBand, string> = {
  none: 'bg-uv-none',
  low: 'bg-uv-low',
  moderate: 'bg-uv-moderate',
  high: 'bg-uv-high',
  'very-high': 'bg-uv-very-high',
  extreme: 'bg-uv-extreme',
}

export function LocationStep({
  city,
  chosen,
  onCityChange,
  onSearch,
  onSelectPlace,
  onMiss,
  onGeolocate,
  loading,
  error,
}: {
  city: string
  /** The place `city` was picked for, if any. */
  chosen: Location | null
  onCityChange: (city: string) => void
  onSearch: () => void
  onSelectPlace: (location: Location) => void
  onMiss: (reason: PlaceSearchMiss) => void
  onGeolocate: () => void
  loading: boolean
  error: string | null
}) {
  return (
    <>
      <h1 tabIndex={-1} className={clsx(HEADING, 'mb-1.5')}>
        {m.whereAreYou}
      </h1>
      <p className={clsx(LEAD, 'mb-5')}>{m.whereLead}</p>
      <label htmlFor="onboarding-city" className="text-13 font-semibold text-ink">
        {m.cityOrLocation}
      </label>
      <div className="mt-1.5">
        <PlaceSearch
          id="onboarding-city"
          placeholder={m.cityPlaceholder}
          value={city}
          onValueChange={onCityChange}
          chosen={chosen}
          onSearch={onSearch}
          onSelect={onSelectPlace}
          onMiss={onMiss}
          busy={loading}
        />
      </div>
      {error && (
        <p role="alert" className="mt-2 text-12 leading-normal text-danger">
          {error}
        </p>
      )}
      <div className="my-4 flex items-center gap-3 text-12 text-ink-3" aria-hidden="true">
        <span className="h-px flex-1 bg-line-strong" />
        {m.or}
        <span className="h-px flex-1 bg-line-strong" />
      </div>
      <button className={PRIMARY} onClick={onGeolocate} disabled={loading}>
        {loading ? (
          m.detecting
        ) : (
          <>
            <MapPin size={16} /> {m.useMyLocation}
          </>
        )}
      </button>
      <DataAttribution compact className="mt-4 text-center text-balance" />
    </>
  )
}

export function UVPreviewStep({
  uv,
  place: { city, region },
  sunUp = false,
  onContinue,
  onBack,
}: {
  uv: number
  place: Pick<Location, 'city' | 'region'>
  /** The sun is above the horizon at the place now (@solara/core sunPhaseAt). */
  sunUp?: boolean
  onContinue: () => void
  onBack?: () => void
}) {
  // Down only when UV is negligible and the sun has not risen or has set: a low morning
  // or evening sun still shows its reading (REVIEW6 L7).
  const sunDown = uv < 0.5 && !sunUp
  return (
    <>
      <div className="flex flex-col items-center pt-2 pb-1 text-center">
        <h1 tabIndex={-1} className="outline-none">
          <span className="mb-0.5 block text-13 font-normal text-ink-3">{m.uvIndexRightNowIn}</span>
          {/* The region tells same-named towns apart before the plan starts on one. */}
          <span className="mb-3.5 block text-16 font-[650] text-balance text-ink">
            {region && region !== city ? `${city}, ${region}` : city}
          </span>
        </h1>
        {sunDown ? (
          // After dark (or before sunrise) a giant "0.0 Low" says nothing useful.
          <>
            <Moon size={44} strokeWidth={1.75} className="mb-2.5 text-ink-3" />
            <p className="mb-2 text-30 leading-none font-[750] text-ink">{m.sunIsDown}</p>
            <p className="mb-[18px] text-14 text-ink-3">{m.uvRightNow(formatUV(uv))}</p>
          </>
        ) : (
          <>
            <p className="mb-2.5 text-[4.25rem] leading-none font-[750] text-ink">{formatUV(uv)}</p>
            {/* The band in the app's one UV palette, as on the dashboard. */}
            <p
              className={clsx(
                'mb-[18px] inline-block rounded-[20px] px-3.5 py-1 text-14 font-medium text-uv-ink',
                UV_FILL[uvBand(uv)],
              )}
            >
              {uvLabel(uv)}
            </p>
          </>
        )}
        <p className="max-w-[20rem] text-14 leading-[1.55] text-ink-2">
          {sunDown ? m.nextSunDown : m.nextSkin}
        </p>
      </div>
      <button className={clsx(PRIMARY, 'mt-5')} onClick={onContinue}>
        {m.continue} <ArrowRight size={16} />
      </button>
      <BackButton onBack={onBack} />
    </>
  )
}

export function SkinStep({
  value,
  uvNow = null,
  last = false,
  onChange,
  onContinue,
  onBack,
}: {
  /** Null until one is chosen, which setup then waits for. */
  value: SkinType | null
  /** The UV reading setup has just shown, if any; the burn times use it when it is high enough. */
  uvNow?: number | null
  /** The last step: its button opens the dashboard. */
  last?: boolean
  onChange: (skin: SkinType) => void
  onContinue: () => void
  onBack?: () => void
}) {
  const [quizOpen, setQuizOpen] = useState(false)
  const burnUV = setupBurnUV(uvNow)
  const optionsRef = useRef<HTMLDivElement>(null)
  return (
    <>
      <h1 tabIndex={-1} className={clsx(HEADING, 'mb-1.5')}>
        {m.yourSkinType}
      </h1>
      <p className={LEAD}>{m.skinLead}</p>
      <p className="mt-1.5 mb-4 text-12 leading-normal text-ink-3" data-testid="skin-burn-note">
        {setupBurnNote(burnUV)}
      </p>
      <div ref={optionsRef} className="flex flex-col gap-[7px]">
        {SKIN_OPTIONS.map(o => {
          const selected = value === o.value
          return (
            <button
              key={o.value}
              aria-pressed={selected}
              onClick={() => onChange(o.value)}
              // The selected ring is a shadow on top of the hairline border, so
              // choosing an option never shifts the text.
              className={clsx(
                'flex items-center justify-between rounded-[10px] border-[0.5px] px-[13px] py-2.5 text-left tight:flex-wrap tight:justify-start',
                selected
                  ? 'border-accent bg-brand/8 shadow-[0_0_0_1px_var(--accent)]'
                  : 'border-line-strong bg-surface-card',
              )}
            >
              <SkinSwatch skin={o.value} size={26} />
              <div className="ml-3 min-w-0 flex-1 tight:basis-[5rem]">
                <p className="text-14 font-semibold text-ink">
                  {o.label} <span className="font-normal text-ink-3">· {o.fitzpatrick}</span>
                </p>
                <p className="text-12 text-ink-3">{o.desc}</p>
              </div>
              <span
                className="ml-3 text-12 whitespace-nowrap text-ink-3 tight:ml-[38px]"
                aria-hidden="true"
              >
                ~{formatDuration(setupBurnMinutes(o.value, burnUV.uv))}
              </span>
              <span className="sr-only">
                {m.aboutMinutes(setupBurnMinutes(o.value, burnUV.uv))}
              </span>
            </button>
          )
        })}
      </div>
      <button
        type="button"
        className="btn btn-ghost mt-2.5 w-full justify-center text-13 text-accent"
        onClick={() => setQuizOpen(true)}
      >
        {m.answer5}
      </button>
      <p className="mt-1.5 text-12 leading-normal text-ink-3" data-testid="skin-not-medical">
        {m.skinNotMedical} {app.healthQualifier}
      </p>
      {quizOpen && (
        <SkinTypeQuiz
          onClose={() => setQuizOpen(false)}
          onUse={skin => {
            onChange(skin)
            setQuizOpen(false)
          }}
        />
      )}
      {last && <p className="mt-1.5 text-12 leading-normal text-ink-3">{m.planSavedHere}</p>}
      {value ? (
        <button className={clsx(PRIMARY, 'mt-3')} onClick={onContinue}>
          {last ? m.seeTodaysPlan : m.continue} <ArrowRight size={16} />
        </button>
      ) : (
        // Says what is missing, at full contrast; pressing it goes to the choices.
        <button
          type="button"
          aria-disabled="true"
          className="btn mt-3 w-full justify-center p-[0.8125rem] text-14 font-semibold text-ink-2 opacity-100"
          onClick={() => optionsRef.current?.querySelector('button')?.focus()}
        >
          {m.chooseSkinFirst}
        </button>
      )}
      <BackButton onBack={onBack} />
    </>
  )
}

/**
 * The last step. A visitor starts right away as a guest (the plan stays on this
 * device) or signs in free to save it; someone already signed in, whose account has
 * no plan yet, finishes by creating it.
 */
export function FinishStep({
  user,
  answers,
  forecastKnown,
  onStartAsGuest,
  onCreateAccount,
  onSignedIn,
  onBack,
}: {
  user: User | null
  answers: UserPreferences
  /** The place's UV loaded during setup; without it, today's windows are not promised. */
  forecastKnown: boolean
  onStartAsGuest: () => void
  onCreateAccount: (user: User) => Promise<void>
  onSignedIn: (account: UserPreferences | null) => void
  onBack?: () => void
}) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function finish(signedInUser: User) {
    setSaving(true)
    setError(null)
    try {
      await onCreateAccount(signedInUser)
    } catch (e) {
      console.error('Account setup failed:', e)
      setError(m.setupSaveFailed)
      setSaving(false)
    }
  }

  if (user) {
    return (
      <>
        <div className="flex flex-col items-center pt-2 pb-1 text-center">
          <h1 tabIndex={-1} className={clsx(HEADING, 'mb-2')}>
            {m.finishSettingUp}
          </h1>
          <p className={clsx(LEAD, 'max-w-[20rem]')}>
            {user.email ? m.savesSetupEmail(user.email) : m.savesSetup}
          </p>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-center text-12 text-danger">
            {error}
          </p>
        )}
        <button
          className={clsx(PRIMARY, 'mt-5')}
          onClick={() => void finish(user)}
          disabled={saving}
        >
          {saving ? (
            m.saving
          ) : (
            <>
              {m.finishSetup} <ArrowRight size={16} />
            </>
          )}
        </button>
        <BackButton onBack={onBack} />
      </>
    )
  }

  return (
    <>
      <div className="flex flex-col items-center pt-2 pb-1 text-center">
        <h1 tabIndex={-1} className={clsx(HEADING, 'mb-2')}>
          {m.allSet}
        </h1>
        <p className={clsx(LEAD, 'max-w-[20.625rem]')}>
          {forecastKnown ? m.allSetLead : m.allSetLeadNoForecast}
        </p>
      </div>
      <button className={clsx(PRIMARY, 'mt-5')} onClick={onStartAsGuest}>
        {m.seeTodaysPlan} <ArrowRight size={16} />
      </button>
      {firebaseEnabled && (
        <div className="mt-4 border-t-[0.5px] border-line-strong pt-4">
          <p className="mb-2.5 text-center text-13 leading-normal text-ink-2">
            {m.orSignInFree(TIER_LIMITS.free.activities)}
          </p>
          <GoogleSignInButton
            label={app.continueWithGoogle}
            seedPrefs={answers}
            onSignedIn={(_user, account) => onSignedIn(account)}
            size="lg"
          />
        </div>
      )}
      <BackButton onBack={onBack} />
    </>
  )
}
