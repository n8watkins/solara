// Keeps an open session and its account in step: saves the changes made here, sends the
// ones that could not be saved once that is possible again, and picks up what another
// device or tab changed. Part of the signed-in account code (lib/session.ts), so it is in
// memory before anything can be changed, and a deploy cannot take it away from an open tab.
import { NewerPreferencesVersionError } from '@solara/core'
import { isWritablePreferences } from '@solara/core/prefs-rules'
import { loadFirestorePrefs } from './account-prefs'
import { saveAccountChanges } from './account-save'
import { saveLocalPrefs } from './local-prefs'
import {
  nextChanges,
  pendingChanges,
  recordChanges,
  resumeChanges,
  sameValue,
  settleChanges,
} from './pending-changes'
import type { UserPreferences } from './types'

/** The account is read again when the app comes back to the front, at most this often. */
export const REFRESH_AFTER_MS = 60_000

/**
 * How soon an account that could not be read is tried again, twice as long each time up to
 * REFRESH_AFTER_MS. Firestore refuses reads at once for a moment after a connection
 * returns, so a Retry pressed right then would otherwise change nothing.
 */
export const UNREAD_RETRY_MS = 2_000

/** How long a save may take before the person is told it has not gone through. */
export const SAVE_TIMEOUT_MS = 15_000

export interface AccountSync {
  /** The account as loaded, with the changes this browser has still to save. */
  prefs: UserPreferences
  /**
   * Saves what `after` changes in `before`, with anything still waiting. Never rejects.
   * Once stopped, it only keeps the change, for the next sync of the account to send.
   */
  save: (before: UserPreferences, after: UserPreferences) => Promise<void>
  stop: () => void
}

/** The server refused the write itself, rather than being out of reach. */
function refused(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code
  return code === 'permission-denied' || code === 'invalid-argument'
}

export function startAccountSync(
  uid: string,
  loaded: UserPreferences,
  {
    setPrefs,
    onError,
    onSaved,
    onGone,
    unread = false,
  }: {
    /** Updates the plan on screen (a React state setter). */
    setPrefs: (update: (shown: UserPreferences | null) => UserPreferences | null) => void
    /** Hears why a change could not be saved. It is kept, and tried again. */
    onError: (error: unknown) => void
    /** Hears that nothing is left to save, with the account as it is on screen. */
    onSaved: (account: UserPreferences) => void
    /** Hears that the account no longer exists on the server. The sync has stopped. */
    onGone: () => void
    /**
     * The account could not be read, so `loaded` is this browser's copy of it. The copy
     * has the pending changes in it already; they stay as they are until it can be read.
     */
    unread?: boolean
  },
): AccountSync {
  let active = true
  // Counts the changes made here, so an answer read before one is never shown over it.
  let saves = 0
  let readAt = unread ? 0 : Date.now()
  let sending: Promise<void> | null = null
  // The last send failed. Another tab of this browser may have sent the changes since.
  let failed = false
  // The server has answered about this account, if only to refuse a change.
  let answered = !unread
  let retry: ReturnType<typeof setTimeout> | undefined
  const waiting = !!pendingChanges(uid)
  let latest = unread ? loaded : resumeChanges(uid, loaded)

  /** Shows the account as it is saved. */
  function show(account: UserPreferences) {
    answered = true
    readAt = Date.now()
    latest = account
    saveLocalPrefs({ ...account, uid })
    setPrefs(shown => (sameValue(shown, account) ? shown : account))
  }

  /** Sends the pending changes, and any made meanwhile, until none are left. */
  async function sendAll() {
    // Null until the server has answered.
    let account = unread ? null : loaded
    for (let next = nextChanges(uid); active && next; next = nextChanges(uid)) {
      try {
        const saved = await saveAccountChanges(uid, next)
        if (!saved) return gone()
        account = saved
      } catch (error) {
        if (refused(error)) answered = true
        // With none made here yet, it is left from an earlier visit. Refused even now, it
        // can never be saved: it goes, and the account shows as it is.
        if (saves || !account || !refused(error)) throw error
      }
      settleChanges(uid, next)
      if (active && !pendingChanges(uid)) show(account)
    }
    if (active) done()
  }

  function gone() {
    if (!active) return
    stop()
    onGone()
  }

  function done() {
    failed = false
    onSaved(latest)
  }

  async function send(): Promise<void> {
    if (!active) return
    if (!pendingChanges(uid)) return done()
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      if (navigator.onLine === false) throw new Error('Offline')
      sending ??= sendAll().finally(() => (sending = null))
      await Promise.race([
        sending,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('The save took too long')), SAVE_TIMEOUT_MS)
        }),
      ])
    } catch (error) {
      failed = true
      if (active) onError(error)
    } finally {
      clearTimeout(timer)
    }
  }

  /** Back online or in front: sends what is waiting, or else reads the account again. */
  async function catchUp() {
    if (navigator.onLine === false) return
    if (failed || pendingChanges(uid)) return send()
    if (document.visibilityState === 'hidden' || Date.now() - readAt < REFRESH_AFTER_MS) return
    const lastRead = readAt
    readAt = Date.now()
    const savesBefore = saves
    const result = await loadFirestorePrefs(uid)
    if (!active) return
    if (result.status === 'missing') return gone()
    // Not read, so the next return to the app may try at once.
    if (result.status === 'error') readAt = lastRead
    else if (saves === savesBefore && !pendingChanges(uid)) show(result.prefs)
  }

  function tryAgainIn(ms: number) {
    retry = setTimeout(() => {
      void catchUp().then(() => {
        if (active && !answered) tryAgainIn(Math.min(ms * 2, REFRESH_AFTER_MS))
      })
    }, ms)
  }

  function stop() {
    active = false
    clearTimeout(retry)
    window.removeEventListener('online', onReturn)
    window.removeEventListener('focus', onReturn)
    document.removeEventListener('visibilitychange', onReturn)
  }

  const onReturn = () => void catchUp()
  window.addEventListener('online', onReturn)
  window.addEventListener('focus', onReturn)
  document.addEventListener('visibilitychange', onReturn)

  if (waiting) void send()
  if (unread) tryAgainIn(UNREAD_RETRY_MS)

  return {
    prefs: latest,
    save(before, after) {
      if (!isWritablePreferences(after)) {
        onError(new NewerPreferencesVersionError(after.schemaVersion))
        return Promise.resolve()
      }
      saves += 1
      latest = after
      recordChanges(uid, before, after)
      saveLocalPrefs({ ...after, uid })
      return send()
    },
    stop,
  }
}
