// Saving changes to the account document in Firestore (users/{uid}). Part of the signed-in
// account code (lib/account-sync.ts), apart from lib/account-prefs.ts, which signing in
// loads too.
import { clientPreferencesUpdate } from '@solara/core'
import { createAccountPrefs } from './account-prefs'
import { loadFirebase } from './firebase'
import { applyChanges, sameValue, type PendingChanges } from './pending-changes'
import { normalizePrefs } from './prefs'
import type { UserPreferences } from './types'

/**
 * Saves this session's changes to the account document, in a transaction that makes them
 * to the document as it is now, so nothing another session saved meanwhile is written
 * over. Only the client-owned fields that change are written (`uid` and `tier` belong to
 * the server), and offline it fails instead of queueing a write for later. Returns the
 * account as saved. If the document does not exist yet, it is created from the onboarding
 * answers in the changed plan only (see `createAccountPrefs`).
 *
 * Throws NewerPreferencesVersionError for a document from a newer schema version.
 */
export async function saveAccountChanges(
  uid: string,
  changes: PendingChanges,
): Promise<UserPreferences> {
  const db = (await loadFirebase())?.db
  if (!db) return changes.to
  const { doc, runTransaction } = await import('firebase/firestore')
  const ref = doc(db, 'users', uid)
  const saved = await runTransaction(db, async tx => {
    const snap = await tx.get(ref)
    if (!snap.exists()) return null
    const stored = snap.data()
    const current = normalizePrefs(stored)
    if (!current) throw new Error('Saved preferences are invalid')
    const before = clientPreferencesUpdate(current)
    const merged = normalizePrefs(applyChanges(current, changes))
    if (!merged) throw new Error('Preferences are missing a valid location')
    // A document in an older shape is written whole, in this one.
    const whole = stored.schemaVersion !== merged.schemaVersion
    const update = Object.entries(clientPreferencesUpdate(merged)).filter(
      ([field, value]) => whole || !sameValue(value, before[field]),
    )
    // tx.update replaces the named top-level fields and never creates the document.
    // (A merging set would deep-merge maps, keeping a stale location.timezone.)
    if (update.length) tx.update(ref, Object.fromEntries(update))
    return merged
  })
  return saved ?? createAccountPrefs(uid, changes.to)
}
