// What this browser changed in the account and has not yet seen saved: the plan before
// those changes and after them. Only what differs between the two is written, onto
// whatever the account holds by then, so a session never writes back a value another one
// changed; and they are kept in this browser until the write goes through, so closing
// Solara offline loses nothing. Part of the signed-in account code (lib/account-sync.ts).
import { CLIENT_PREFERENCE_FIELDS, groupMembers } from '@solara/core'
import { TIER_LIMITS } from '@solara/core/tiers'
import { normalizePrefs } from './prefs'
import { activeProfile, defaultProfile } from './profiles'
import type { Profile, SkinType, UserPreferences } from './types'

export const PENDING_CHANGES_KEY = 'solara_pending_changes'

type Field = (typeof CLIENT_PREFERENCE_FIELDS)[number]

/** A plan before and after changes made here: what differs between them is the change. */
export interface PendingChanges {
  from: UserPreferences
  to: UserPreferences
}

/**
 * What is written together, apart from the rest, when its first field changed: each long
 * list takes most of what the rules can check in one write (the expression budget in
 * firestore.rules), and the people go with the settings about them.
 */
const APART: readonly (readonly Field[])[] = [
  ['activities'],
  ['savedLocations'],
  ['profiles', 'activeProfileId', 'skinType', 'groupMode', 'groupProfileIds'],
]

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

/** Equal as stored: the order of keys and keys left undefined make no difference. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (!isObject(a) || !isObject(b) || Array.isArray(a) !== Array.isArray(b)) return false
  if (Array.isArray(a) && a.length !== (b as unknown as unknown[]).length) return false
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every(key =>
    sameValue(a[key], b[key]),
  )
}

function changedFields({ from, to }: PendingChanges): Field[] {
  return CLIENT_PREFERENCE_FIELDS.filter(
    field => field !== 'schemaVersion' && !sameValue(from[field], to[field]),
  )
}

const ME = defaultProfile('fair').id

/** The saved profiles, or the implicit "Me", which is saved with the first one added. */
function people(prefs: UserPreferences): Profile[] {
  return prefs.profiles?.length ? prefs.profiles : [defaultProfile(prefs.skinType)]
}

/** The people in the group, which left unset is everyone. */
const groupIds = (prefs: UserPreferences) => groupMembers(prefs).map(person => person.id)

/** What makes a list's entry the same entry: its id, its place, or the value itself. */
function entryKey(entry: unknown): string {
  if (!isObject(entry)) return String(entry)
  return typeof entry.id === 'string' ? entry.id : `${String(entry.lat)},${String(entry.lon)}`
}

/** A list with the additions, edits and removals of `from` -> `to` made to `current`. */
function mergeList(
  from: readonly unknown[],
  to: readonly unknown[],
  current: readonly unknown[],
  cap = Infinity,
): unknown[] {
  const before = new Map(from.map(entry => [entryKey(entry), entry]))
  const now = new Map(current.map(entry => [entryKey(entry), entry]))
  const after = new Set(to.map(entryKey))
  const merged = to.flatMap(entry => {
    const key = entryKey(entry)
    if (!before.has(key) || !sameValue(before.get(key), entry)) return [entry]
    // Not touched here: as the account has it now, or gone if it was removed there.
    return now.has(key) ? [now.get(key)] : []
  })
  // Added elsewhere meanwhile.
  merged.push(...current.filter(e => !after.has(entryKey(e)) && !before.has(entryKey(e))))
  // Over the plan's cap the account would refuse the list: what it already holds stays.
  const room = Math.max(cap, current.length)
  for (let i = merged.length - 1; i >= 0 && merged.length > room; i--) {
    if (!now.has(entryKey(merged[i]))) merged.splice(i, 1)
  }
  return merged
}

/** What `field`, changed here, becomes in `prefs`. */
function mergeField(field: Field, { from, to }: PendingChanges, prefs: UserPreferences): unknown {
  const limits = TIER_LIMITS[prefs.tier]
  switch (field) {
    case 'activities':
    case 'savedLocations':
      return mergeList(from[field], to[field], prefs[field], limits[field])
    case 'profiles':
      return to.profiles?.length
        ? mergeList(people(from), to.profiles, people(prefs), limits.profiles)
        : mergeList(people(from), [], prefs.profiles ?? [])
    case 'groupProfileIds':
      return mergeList(groupIds(from), groupIds(to), groupIds(prefs))
    case 'hiddenActivitySuggestionIds':
    case 'collapsedActivityCategories':
      return mergeList(from[field], to[field], prefs[field])
    default:
      // Clients replace settings and never remove them (clientPreferencesUpdate).
      return to[field] ?? prefs[field]
  }
}

/** The skin type Settings set for the person plans are for, unless it is their own. */
function override(prefs: UserPreferences): SkinType | undefined {
  return activeProfile(prefs).skinType === prefs.skinType ? undefined : prefs.skinType
}

/** `prefs` with the changes made to it. */
export function applyChanges(prefs: UserPreferences, changes: PendingChanges): UserPreferences {
  const { from, to } = changes
  const merged: UserPreferences = {
    ...prefs,
    ...Object.fromEntries(
      changedFields(changes).map(field => [field, mergeField(field, changes, prefs)]),
    ),
    activeProfileId: prefs.activeProfileId,
    skinType: prefs.skinType,
  }
  if (!to.profiles?.length && from.skinType !== to.skinType) {
    // With nobody saved here, it is "Me" who got another skin type, also if saved by now.
    const { skinType } = to
    merged.skinType = skinType
    merged.profiles = merged.profiles?.map(p => (p.id === ME ? { ...p, skinType } : p))
  } else if (!merged.profiles?.length && prefs.profiles?.length) {
    // Nobody is left: it is "Me" again, not whoever the account's skin type was for.
    const me = [to, prefs].flatMap(people).find(p => p.id === ME)
    if (me) merged.skinType = me.skinType
  }
  // Whom plans are for and the skin type they use are one setting, so nobody gets the skin
  // type another device meant for someone else: the person's own, as saved by now, or the
  // one Settings set for them.
  const person = activeProfile(to).id
  const set = override(to)
  const chosen = person !== activeProfile(from).id || set !== override(from)
  const picked = chosen && people(merged).find(p => p.id === person)
  if (picked) return { ...merged, activeProfileId: person, skinType: set ?? picked.skinType }
  // Not chosen here, or someone who is gone from the account: as the account has it.
  const now = activeProfile(merged)
  const kept = now.id === activeProfile(prefs).id ? override(prefs) : undefined
  return { ...merged, skinType: kept ?? now.skinType }
}

interface Stored extends PendingChanges {
  uid: string
}

/** Keeps the changes for this page where the browser refuses to store them. */
let unstored: Stored | null = null

function write(uid: string, changes: PendingChanges): void {
  if (!changedFields(changes).length) return clearPendingChanges()
  const stored = { uid, ...changes }
  try {
    localStorage.setItem(PENDING_CHANGES_KEY, JSON.stringify(stored))
    unstored = null
  } catch {
    unstored = stored
  }
}

export function clearPendingChanges(): void {
  unstored = null
  try {
    localStorage.removeItem(PENDING_CHANGES_KEY)
  } catch {}
}

/** The account's changes not yet saved to it, or null. */
export function pendingChanges(uid: string): PendingChanges | null {
  let stored: Stored | null = unstored
  if (!stored) {
    try {
      stored = JSON.parse(localStorage.getItem(PENDING_CHANGES_KEY) ?? 'null') as Stored | null
    } catch {}
  }
  if (stored?.uid !== uid) return null
  const from = normalizePrefs(stored.from)
  const to = normalizePrefs(stored.to)
  return from && to && changedFields({ from, to }).length ? { from, to } : null
}

/** Adds what `after` changes in `before` to the account's pending changes. */
export function recordChanges(uid: string, before: UserPreferences, after: UserPreferences): void {
  const change = { from: before, to: after }
  const pending = pendingChanges(uid)
  // Onto the earlier ones, which may be another tab's, so neither replaces the other.
  write(uid, pending ? { from: pending.from, to: applyChanges(pending.to, change) } : change)
}

/**
 * The account as just loaded, with the changes still waiting made to it. From here on they
 * are changes to this account, so what is done next to anything in it counts as one too.
 */
export function resumeChanges(uid: string, loaded: UserPreferences): UserPreferences {
  const pending = pendingChanges(uid)
  if (!pending) return loaded
  const to = applyChanges(loaded, pending)
  write(uid, { from: loaded, to })
  return to
}

/** The pending changes to send next, as few as have to go in a write of their own (APART). */
export function nextChanges(uid: string): PendingChanges | null {
  const pending = pendingChanges(uid)
  if (!pending) return null
  const { from, to } = pending
  const fields = APART.find(([list]) => !sameValue(from[list!], to[list!]))
  // As if nothing else had changed.
  return fields
    ? { from: { ...to, ...Object.fromEntries(fields.map(field => [field, from[field]])) }, to }
    : pending
}

/** Drops the changes just saved (`sent`); one changed again meanwhile stays pending. */
export function settleChanges(uid: string, sent: PendingChanges): void {
  const pending = pendingChanges(uid)
  if (!pending) return
  const saved = Object.fromEntries(changedFields(sent).map(field => [field, sent.to[field]]))
  write(uid, { from: { ...pending.from, ...saved }, to: pending.to })
}
