import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getDoc, runTransaction, txSet, txUpdate } = vi.hoisted(() => ({
  getDoc: vi.fn(),
  runTransaction: vi.fn(),
  txSet: vi.fn(),
  txUpdate: vi.fn(),
}))

vi.mock('firebase/firestore', () => ({
  doc: vi.fn(() => ({ path: 'users/test-user' })),
  getDoc,
  runTransaction,
}))

vi.mock('@/lib/firebase', () => ({ loadFirebase: async () => ({ db: { kind: 'test-db' } }) }))

import { FirebaseError } from 'firebase/app'
import { loadFirestorePrefs } from '@/lib/account-prefs'
import { saveAccountChanges } from '@/lib/account-save'
import type { PendingChanges } from '@/lib/pending-changes'
import { defaultPrefs, saveLocalPrefs } from '@/lib/local-prefs'
import { loadLocalPrefs, NewerPreferencesVersionError, PREFS_SCHEMA_VERSION } from '@/lib/prefs'
import type { UserPreferences } from '@/lib/types'

const savedPrefs = {
  uid: 'test-user',
  location: { lat: 34.05, lon: -118.24, city: 'Los Angeles', region: 'CA' },
  skinType: 'fair',
  sunscreen: false,
  activities: [],
  tier: 'free',
  onboardingComplete: true,
}

describe('loadFirestorePrefs', () => {
  beforeEach(() => getDoc.mockReset())

  it('distinguishes a missing document from a failed read', async () => {
    getDoc.mockResolvedValueOnce({ exists: () => false })
    await expect(loadFirestorePrefs('test-user')).resolves.toEqual({ status: 'missing' })

    getDoc.mockRejectedValueOnce(new Error('offline'))
    const failed = await loadFirestorePrefs('test-user')
    expect(failed.status).toBe('error')
    if (failed.status === 'error') expect(failed.error.message).toBe('offline')
  })

  it('returns normalized preferences for an existing document', async () => {
    getDoc.mockResolvedValueOnce({ exists: () => true, data: () => savedPrefs })
    const result = await loadFirestorePrefs('test-user')
    expect(result.status).toBe('found')
    if (result.status === 'found') {
      expect(result.prefs.uid).toBe('test-user')
      expect(result.prefs.schemaVersion).toBe(2)
    }
  })

  it('reports malformed saved preferences instead of treating them as new', async () => {
    getDoc.mockResolvedValueOnce({ exists: () => true, data: () => ({ uid: 'test-user' }) })
    const result = await loadFirestorePrefs('test-user')
    expect(result.status).toBe('error')
  })
})

describe('saveAccountChanges', () => {
  const run = {
    id: 'run',
    name: 'Run',
    icon: '🏃',
    durationMins: 30,
    maxUV: 4,
    sunscreen: false,
  }
  /** What this session has on screen. */
  const prefs: UserPreferences = {
    ...defaultPrefs({ lat: 34.05, lon: -118.24, city: 'Los Angeles', region: 'CA' }),
    uid: 'test-user',
    tier: 'free',
    onboardingComplete: true,
  }
  const toOlive: PendingChanges = { from: prefs, to: { ...prefs, skinType: 'olive' } }
  /** The document as it is by now, with changes of another device's. */
  const stored = { ...prefs, tier: 'paid', activities: [run], clockFormat: '24h' }
  const holds = (data: unknown) =>
    getDoc.mockResolvedValue({ exists: () => data !== null, data: () => data })
  const written = () => txUpdate.mock.calls.map(call => call[1] as Record<string, unknown>)

  beforeEach(() => {
    getDoc.mockReset()
    txSet.mockReset()
    txUpdate.mockReset()
    runTransaction.mockReset()
    runTransaction.mockImplementation(async (_db: unknown, fn: (tx: unknown) => unknown) =>
      fn({ get: () => getDoc(), set: txSet, update: txUpdate }),
    )
  })

  it('writes only the change, onto the document as it is now', async () => {
    holds(stored)
    const saved = await saveAccountChanges('test-user', toOlive)
    // The rest is another session's to change, and `uid` and `tier` the server's.
    expect(written()).toEqual([{ skinType: 'olive' }])
    expect(saved).toMatchObject({ skinType: 'olive', tier: 'paid', clockFormat: '24h' })
    expect(saved.activities).toEqual([run])
  })

  it('writes the skin type of the person it switches to', async () => {
    const profiles: UserPreferences['profiles'] & {} = [
      { id: 'me', name: 'Me', skinType: 'fair', icon: '🧑' },
      { id: 'kid', name: 'Kid', skinType: 'very-fair', icon: '🧒' },
    ]
    holds({ ...stored, profiles, activeProfileId: 'me', skinType: 'fair' })
    const seen: UserPreferences = { ...prefs, profiles, activeProfileId: 'me', skinType: 'fair' }
    // As another device saw the kid's skin type before it changed.
    const to: UserPreferences = {
      ...seen,
      profiles: [profiles[0]!, { ...profiles[1]!, skinType: 'medium' }],
      activeProfileId: 'kid',
      skinType: 'medium',
    }
    await saveAccountChanges('test-user', { from: { ...seen, profiles: to.profiles }, to })
    expect(written()).toEqual([{ activeProfileId: 'kid', skinType: 'very-fair' }])
  })

  it('writes nothing when the account already has the change', async () => {
    holds({ ...stored, skinType: 'olive' })
    await saveAccountChanges('test-user', toOlive)
    expect(written()).toEqual([])
  })

  it('persists removing the last profile', async () => {
    const profiles: UserPreferences['profiles'] = [
      { id: 'kid', name: 'Kid', skinType: 'fair', icon: '🧒' },
    ]
    holds({ ...stored, profiles, activeProfileId: 'kid' })
    const from: UserPreferences = { ...prefs, profiles, activeProfileId: 'kid' }
    await saveAccountChanges('test-user', { from, to: prefs })
    expect(written()).toEqual([{ profiles: [] }])
  })

  it('writes a document in an older shape whole, in this one', async () => {
    // Version 1 had one sunscreen setting for every activity.
    const { schemaVersion: _version, ...older } = stored
    const { sunscreen: _sunscreen, ...oldRun } = run
    holds({ ...older, sunscreen: true, activities: [oldRun] })
    await saveAccountChanges('test-user', toOlive)
    expect(written()).toEqual([
      expect.objectContaining({
        schemaVersion: PREFS_SCHEMA_VERSION,
        skinType: 'olive',
        activities: [{ ...run, sunscreen: true }],
      }),
    ])
    expect(written()[0]).not.toHaveProperty('uid')
    expect(written()[0]).not.toHaveProperty('tier')
  })

  it('creates a missing account from onboarding answers only', async () => {
    holds(null)
    const seen: UserPreferences = { ...prefs, tier: 'paid', skinType: 'olive', activities: [run] }
    const to = { ...seen, sunscreen: true }
    const saved = await saveAccountChanges('test-user', { from: seen, to })
    expect(txUpdate).not.toHaveBeenCalled()
    expect(txSet).toHaveBeenCalledTimes(1)
    const created = txSet.mock.calls[0]?.[1] as UserPreferences
    expect(created).toMatchObject({ uid: 'test-user', tier: 'free', skinType: 'olive' })
    expect(created.activities).toEqual([])
    expect(saved).toEqual(created)
  })

  it('reports a write the account refuses', async () => {
    const denied = new FirebaseError('permission-denied', 'denied')
    runTransaction.mockRejectedValueOnce(denied)
    await expect(saveAccountChanges('test-user', toOlive)).rejects.toBe(denied)
    expect(txSet).not.toHaveBeenCalled()
  })

  it('refuses to write to a document from a newer schema version', async () => {
    holds({ ...stored, schemaVersion: PREFS_SCHEMA_VERSION + 1 })
    await expect(saveAccountChanges('test-user', toOlive)).rejects.toBeInstanceOf(
      NewerPreferencesVersionError,
    )
    expect(txUpdate).not.toHaveBeenCalled()
  })
})

describe('local preferences and newer schema versions', () => {
  const store = new Map<string, string>()
  beforeEach(() => {
    store.clear()
    vi.stubGlobal('window', {})
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key),
    })
  })

  it('never overwrites a copy written by a newer client', () => {
    const newer = JSON.stringify({ ...savedPrefs, schemaVersion: PREFS_SCHEMA_VERSION + 1, x: 1 })
    store.set('solara_prefs', newer)
    const loaded = loadLocalPrefs()
    expect(loaded?.schemaVersion).toBe(PREFS_SCHEMA_VERSION + 1)
    expect(store.get('solara_prefs')).toBe(newer)
    saveLocalPrefs({ ...loaded!, skinType: 'olive' })
    expect(store.get('solara_prefs')).toBe(newer)
  })

  it('rewrites an older copy in the current shape', () => {
    store.set('solara_prefs', JSON.stringify({ ...savedPrefs, schemaVersion: undefined }))
    loadLocalPrefs()
    expect(JSON.parse(store.get('solara_prefs')!).schemaVersion).toBe(PREFS_SCHEMA_VERSION)
  })
})
