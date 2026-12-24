// Account boundaries on a shared browser. Solara keeps a few things in
// localStorage next to Firebase Auth's own session: the last-used preferences,
// the weather cache and per-account notification state. None of it may carry over
// from one account to the next, whether the previous person signed out or their
// session simply ended.
import { clearTravel } from './travel-place'
import { loadedFirebase } from './firebase'
import { clearWeatherCache } from './cache'
import { clearLocalNotificationState, disableNotifications } from './notifications'
import { clearGuestData, loadGuestPrefs } from './guest'
import { clearReplacedGuestPlan, replacedGuestPlan, saveReplacedGuestPlan } from './guest-replaced'
import { createAccountPrefs, loadFirestorePrefs } from './account-prefs'
import { clearLocalPrefs } from './local-prefs'
import { clearPendingChanges } from './pending-changes'
import { loadLocalPrefs } from './prefs'
import { ACCOUNT_OWNER_KEY } from './app-routes'
import { adoptGuestVitaminDLog } from './vitamin-d-owner'
import type { UserPreferences } from './types'

// Part of the signed-in account code: the device's language on an account on Automatic.
export { syncDeviceLanguage } from './device-language'
// And what saves its changes and picks up other devices'.
export { startAccountSync } from './account-sync'

/** Sign-out stopped because this device could not be unsubscribed from notifications. */
export class SignOutBlockedError extends Error {
  constructor(cause: unknown) {
    super('Notifications could not be disabled on this device', { cause })
    this.name = 'SignOutBlockedError'
  }
}

function readOwner(): string | null {
  try {
    return localStorage.getItem(ACCOUNT_OWNER_KEY)
  } catch {
    return null
  }
}

function writeOwner(uid: string): void {
  try {
    localStorage.setItem(ACCOUNT_OWNER_KEY, uid)
  } catch {}
}

/**
 * Removes every piece of account data Solara keeps in this browser outside Firebase Auth.
 * The vitamin D log stays: it is kept only on this device, under its account's own key, so
 * a sign-out or another account only hides it (lib/vitamin-d-switch.ts, ROADMAP item 48).
 * A visit to another place (ROADMAP item 54) goes.
 */
export function clearAccountData(): void {
  clearLocalPrefs()
  clearPendingChanges()
  // A visit and "Not now" areas belong to whoever was signed in (lib/travel-place.ts).
  clearTravel()
  clearWeatherCache()
  clearReplacedGuestPlan()
  try {
    localStorage.removeItem(ACCOUNT_OWNER_KEY)
  } catch {}
}

/**
 * The only supported way to sign out. Turns off notifications for this device
 * first (and stops with `SignOutBlockedError` if that fails, so the device never
 * keeps receiving the account's notifications), then clears local account data
 * and ends the Firebase session.
 */
export async function signOutAndClear(uid: string | null | undefined): Promise<void> {
  if (uid) {
    try {
      await disableNotifications(uid)
    } catch (error) {
      throw new SignOutBlockedError(error)
    }
  }
  clearAccountData()
  clearGuestData()
  // Someone signed in has Firebase loaded; with nothing loaded there is no session.
  const auth = loadedFirebase()?.auth
  if (auth) {
    const { signOut } = await import('firebase/auth')
    await signOut(auth)
  }
}

/**
 * Called when `uid` signs in. If the data stored in this browser belongs to a
 * different account (for example because that session expired instead of signing
 * out), it is discarded before anything reads it.
 */
export async function claimLocalData(uid: string): Promise<void> {
  const owner = readOwner()
  const localOwner = loadLocalPrefs()?.uid || null
  const previous = [owner, localOwner].find(id => id && id !== uid)
  if (previous) {
    clearAccountData()
    await clearLocalNotificationState(previous).catch(error =>
      console.error('Could not clear the previous account notification state:', error),
    )
  }
  writeOwner(uid)
}

export type AccountLoadResult =
  | { status: 'ready'; prefs: UserPreferences }
  | { status: 'needs-onboarding' }
  | { status: 'error'; stage: 'load' | 'create'; error: Error }

/**
 * Loads the signed-in account's preferences. A brand-new account is created from the
 * guest plan kept in this browser (lib/guest.ts), else from setup answers left here
 * that were never tied to another account; with neither, the person goes through
 * setup. An account that already exists always keeps its own plan.
 *
 * Once an account is ready, the guest plan is removed from this browser: it carried
 * over into a new account or gave way to an existing one, and either way no later
 * account on this device may inherit it. When it gave way, what it held that the
 * account does not is recorded for a one-time notice (lib/guest-replaced.ts). The
 * plan is read, recorded and removed in one synchronous step, so of two loads that
 * race (the auth listener's and the reload after sign-in) only one records it.
 *
 * `signedIn` is the account document as sign-in read or created it in its
 * `createAccountPrefs` transaction. When it belongs to `uid` it is used as is: reading
 * the document again could be answered by a Firestore listen that started before that
 * transaction committed (the auth listener's own load), which still reports a brand-new
 * account as missing.
 */
export async function loadAccountPrefs(
  uid: string,
  signedIn?: UserPreferences | null,
): Promise<AccountLoadResult> {
  const result = await loadOrCreateAccount(uid, signedIn)
  if (result.status === 'ready') {
    const replaced = replacedGuestPlan(await loadGuestPrefs(), result.prefs)
    if (replaced) saveReplacedGuestPlan(uid, replaced)
    clearGuestData()
    // The guest's vitamin D log goes with the guest plan, to the account.
    adoptGuestVitaminDLog(uid)
  }
  return result
}

async function loadOrCreateAccount(
  uid: string,
  signedIn?: UserPreferences | null,
): Promise<AccountLoadResult> {
  await claimLocalData(uid)
  if (signedIn?.uid === uid) return { status: 'ready', prefs: signedIn }
  const result = await loadFirestorePrefs(uid)
  if (result.status === 'error') return { status: 'error', stage: 'load', error: result.error }
  if (result.status === 'found') return { status: 'ready', prefs: result.prefs }

  // Changes made to an account that is gone do not carry over to a new one.
  clearPendingChanges()
  const guest = await loadGuestPrefs()
  const local = loadLocalPrefs()
  const seed = guest ?? (local && (!local.uid || local.uid === uid) ? local : null)
  if (!seed) return { status: 'needs-onboarding' }
  try {
    return {
      status: 'ready',
      prefs: await createAccountPrefs(uid, seed, guest ? 'guest' : 'setup'),
    }
  } catch (error) {
    return {
      status: 'error',
      stage: 'create',
      error: error instanceof Error ? error : new Error('Could not create the account'),
    }
  }
}
