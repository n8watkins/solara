// Account boundaries on a shared browser. Solara keeps a few things in
// localStorage next to Firebase Auth's own session: the last-used preferences,
// the weather cache and per-account notification state. None of it may carry over
// from one account to the next, whether the previous person signed out or their
// session simply ended.
import { clearTravel, readTravel, travelOwner } from './travel-place'
import { loadedFirebase } from './firebase'
import { clearWeatherCache } from './cache'
import { syncDeviceLanguage } from './device-language'
import {
  clearLocalNotificationState,
  disableNotifications,
  enableNotifications,
  migrateLegacyNotificationToken,
  notificationsEnabledLocally,
} from './notifications'
import { clearGuestData, loadGuestPrefs } from './guest'
import {
  clearReplacedGuestPlan,
  readReplacedGuestPlan,
  replacedGuestPlan,
  saveReplacedGuestPlan,
} from './guest-replaced'
import { createAccountPrefs, loadFirestorePrefs } from './account-prefs'
import { accountDeleted } from './deleted-account'
import { clearLocalPrefs, saveLocalPrefs } from './local-prefs'
import { clearPendingChanges, pendingChanges } from './pending-changes'
import { loadLocalPrefs } from './prefs'
import { ACCOUNT_OWNER_KEY } from './app-routes'
import { adoptGuestVitaminDLog, clearVitaminDLog } from './vitamin-d-owner'
import type { UserPreferences } from './types'
import m from '@/messages/settings'

// Part of the signed-in account code: what saves its changes and picks up other devices'.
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
 * Removes what this browser keeps of `uid`, an account the server says is gone (deleted on
 * another device). Unlike clearAccountData, it leaves anything of a guest's or of another
 * account's alone, since either may have used Solara here since. Never throws.
 */
export async function clearGoneAccount(uid: string): Promise<void> {
  if (loadLocalPrefs()?.uid === uid) clearLocalPrefs()
  if (pendingChanges(uid)) clearPendingChanges()
  const { visit, notNow } = readTravel(travelOwner(uid))
  if (visit || notNow.length) clearTravel()
  if (readReplacedGuestPlan(uid)) clearReplacedGuestPlan()
  clearVitaminDLog(uid)
  if (readOwner() === uid) {
    clearWeatherCache()
    try {
      localStorage.removeItem(ACCOUNT_OWNER_KEY)
    } catch {}
  }
  await clearLocalNotificationState(uid).catch(error =>
    console.error('Could not clear the deleted account notification state:', error),
  )
}

/**
 * After `uid`'s session ended without a sign-out here: clears its data when the account
 * was deleted (clearGoneAccount). When the session only ended, or that cannot be told, the
 * data stays for when the person signs back in.
 */
export async function clearIfDeleted(uid: string, refreshToken: string): Promise<void> {
  if (readOwner() !== uid || !(await accountDeleted(refreshToken))) return
  // Someone else may have signed in while the server was asked.
  if (readOwner() === uid) await clearGoneAccount(uid)
}

/**
 * What follows an account's load, once its plan shows: this browser's copy for the next
 * start (lib/cached-account.ts), the language of its pushes, and this device's
 * notifications. `savedLanguage` hears the device language if the account got a new one.
 */
export function accountOpened(
  uid: string,
  prefs: UserPreferences,
  savedLanguage: (deviceLanguage: UserPreferences['deviceLanguage']) => void,
): void {
  saveLocalPrefs({ ...prefs, uid })
  // On Automatic, the account keeps the language this device resolves, so its pushes are
  // written in it; only when it changes, so the last device to open the app wins.
  void syncDeviceLanguage(uid, prefs, savedLanguage)
  if (prefs.tier === 'paid') {
    refreshNotifications(uid).catch(err => console.error('Notification refresh failed:', err))
  }
}

async function refreshNotifications(uid: string): Promise<void> {
  await migrateLegacyNotificationToken(uid)
  if (notificationsEnabledLocally(uid)) await enableNotifications(uid)
}

/** Said over the account's dashboard while the account itself cannot be read. */
export function accountUnreachable(): string {
  return m.accountUnreachable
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
 * setup. An account that already exists always keeps its own plan, and one that is gone
 * though this browser has its copy (deleted on another device) leaves nothing behind.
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
  // Asked first: a load running beside this one may keep the copy of an account just created.
  const existed = loadLocalPrefs()?.uid === uid || !!pendingChanges(uid)
  const result = await loadFirestorePrefs(uid)
  if (result.status === 'error') return { status: 'error', stage: 'load', error: result.error }
  if (result.status === 'found') return { status: 'ready', prefs: result.prefs }

  if (existed) {
    await clearGoneAccount(uid)
    // Still signed in, and about to set the account up again.
    writeOwner(uid)
  }
  const guest = await loadGuestPrefs()
  const local = loadLocalPrefs()
  const seed = guest ?? (local && !local.uid ? local : null)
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
