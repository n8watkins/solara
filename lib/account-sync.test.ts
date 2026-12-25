// An open session kept in step with its account: what it saves, what waits for the
// connection, and what it picks up from other devices. The account here is a plain object
// that the changes are made to, as saveAccountChanges does in Firestore.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FirestorePrefsResult } from './account-prefs'
import type { PendingChanges } from './pending-changes'
import type { Location, UserPreferences } from './types'

const { loadFirestorePrefs, saveAccountChanges } = vi.hoisted(() => ({
  loadFirestorePrefs: vi.fn<() => Promise<FirestorePrefsResult>>(),
  saveAccountChanges:
    vi.fn<(uid: string, changes: PendingChanges) => Promise<UserPreferences | null>>(),
}))
vi.mock('./account-prefs', () => ({ loadFirestorePrefs }))
vi.mock('./account-save', () => ({ saveAccountChanges }))

import { NewerPreferencesVersionError, PREFS_SCHEMA_VERSION } from '@solara/core'
import {
  REFRESH_AFTER_MS,
  SAVE_TIMEOUT_MS,
  UNREAD_RETRY_MS,
  startAccountSync,
} from './account-sync'
import { defaultPrefs, PREFS_KEY } from './local-prefs'
import { applyChanges, clearPendingChanges, pendingChanges, recordChanges } from './pending-changes'

const UID = 'ana'
const LA: Location = { lat: 34.05, lon: -118.24, city: 'Los Angeles', region: 'CA' }
const PLAN: UserPreferences = { ...defaultPrefs(LA), uid: UID, tier: 'free', skinType: 'fair' }

const storage = new Map<string, string>()
let page: EventTarget
let front: EventTarget & { visibilityState: string }
/** The account as saved, which other devices change too. */
let account: UserPreferences
/** What is on screen, and what App last heard: why a save failed, 'saved' or 'gone'. */
let screen: UserPreferences | null
let heard: unknown

function open(loaded = account, unread = false) {
  const sync = startAccountSync(UID, loaded, {
    unread,
    setPrefs: update => (screen = update(screen)),
    onError: error => (heard = error),
    onSaved: () => (heard = 'saved'),
    onGone: () => (heard = 'gone'),
  })
  screen = sync.prefs
  return sync
}

/** Changes the plan on screen and saves it, as App does. */
function change(sync: ReturnType<typeof open>, patch: Partial<UserPreferences>) {
  const before = screen!
  screen = { ...before, ...patch }
  return sync.save(before, screen)
}

function connection(onLine: boolean) {
  vi.stubGlobal('navigator', { onLine })
  page.dispatchEvent(new Event(onLine ? 'online' : 'offline'))
}

const settled = () => vi.advanceTimersByTimeAsync(0)
const denied = () => Object.assign(new Error('denied'), { code: 'permission-denied' })

beforeEach(() => {
  vi.useFakeTimers()
  storage.clear()
  page = new EventTarget()
  front = Object.assign(new EventTarget(), { visibilityState: 'visible' })
  vi.stubGlobal('window', page)
  vi.stubGlobal('document', front)
  vi.stubGlobal('navigator', { onLine: true })
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
    removeItem: (key: string) => void storage.delete(key),
  })
  clearPendingChanges()
  account = PLAN
  heard = undefined
  loadFirestorePrefs
    .mockReset()
    .mockImplementation(async () => ({ status: 'found', prefs: account }))
  saveAccountChanges
    .mockReset()
    .mockImplementation(async (_uid, changes) => (account = applyChanges(account, changes)))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('saving', () => {
  it('saves only the change, and shows what another device saved meanwhile', async () => {
    const sync = open()
    account = { ...account, skinType: 'very-fair' }
    await change(sync, { clockFormat: '24h' })
    expect(saveAccountChanges.mock.calls.map(call => call[1])).toEqual([
      { from: PLAN, to: { ...PLAN, clockFormat: '24h' } },
    ])
    expect(account).toEqual({ ...PLAN, skinType: 'very-fair', clockFormat: '24h' })
    expect(screen).toEqual(account)
    expect(JSON.parse(storage.get(PREFS_KEY)!)).toMatchObject({ skinType: 'very-fair' })
    expect(heard).toBe('saved')
    expect(pendingChanges(UID)).toBeNull()
  })

  it('writes nothing when nothing changed', async () => {
    const sync = open()
    account = { ...account, skinType: 'very-fair' }
    await change(sync, {})
    expect(saveAccountChanges).not.toHaveBeenCalled()
  })

  it('sends a change made during a save after it, and shows neither too early', async () => {
    const sync = open()
    const first = change(sync, { sunscreen: true })
    const second = change(sync, { clockFormat: '24h' })
    const shown = screen
    await Promise.all([first, second])
    expect(account).toEqual({ ...PLAN, sunscreen: true, clockFormat: '24h' })
    // The same plan as was on screen, so nothing is drawn again.
    expect(screen).toBe(shown)
  })

  it('says so when a save takes too long, and takes it back once it goes through', async () => {
    const sync = open()
    let answer = () => {}
    saveAccountChanges.mockImplementationOnce(
      (_uid, changes) =>
        new Promise(resolve => {
          answer = () => resolve((account = applyChanges(account, changes)))
        }),
    )
    const save = change(sync, { sunscreen: true })
    await vi.advanceTimersByTimeAsync(SAVE_TIMEOUT_MS)
    await save
    expect(heard).toBeInstanceOf(Error)
    answer()
    await settled()
    expect(heard).toBe('saved')
    expect(account.sunscreen).toBe(true)
  })

  it('never saves to an account a newer Solara wrote', async () => {
    const sync = open({ ...PLAN, schemaVersion: PREFS_SCHEMA_VERSION + 1 })
    await change(sync, { sunscreen: true })
    expect(heard).toBeInstanceOf(NewerPreferencesVersionError)
    expect(saveAccountChanges).not.toHaveBeenCalled()
    expect(pendingChanges(UID)).toBeNull()
  })
})

describe('offline', () => {
  it('says so at once, and saves the change when the connection returns', async () => {
    const sync = open()
    connection(false)
    await change(sync, { sunscreen: true })
    expect(heard).toBeInstanceOf(Error)
    expect(saveAccountChanges).not.toHaveBeenCalled()
    // Another device's change, which must survive.
    account = { ...account, skinType: 'very-fair' }
    // Even with another tab in front.
    front.visibilityState = 'hidden'
    connection(true)
    await settled()
    expect(account).toEqual({ ...PLAN, skinType: 'very-fair', sunscreen: true })
    expect(screen).toEqual(account)
    expect(heard).toBe('saved')
  })

  it('saves at the next start what the last visit could not', async () => {
    const last = open()
    connection(false)
    await change(last, { sunscreen: true })
    last.stop()
    account = { ...account, skinType: 'very-fair' }
    connection(true)
    // Shown with the change from the first moment, not only once it is saved.
    expect(open().prefs).toEqual({ ...PLAN, skinType: 'very-fair', sunscreen: true })
    await settled()
    expect(account).toEqual({ ...PLAN, skinType: 'very-fair', sunscreen: true })
    expect(pendingChanges(UID)).toBeNull()
  })

  it('drops only what the account still refuses at the next start, and shows the account', async () => {
    const activities = [
      { id: 'run', name: 'Run', icon: '🏃', durationMins: 30, maxUV: 4, sunscreen: false },
    ]
    recordChanges(UID, PLAN, { ...PLAN, activities, savedLocations: [LA], sunscreen: true })
    saveAccountChanges.mockRejectedValueOnce(denied())
    open()
    expect(screen!.activities).toEqual(activities)
    await settled()
    expect(account).toEqual({ ...PLAN, savedLocations: [LA], sunscreen: true })
    expect(screen).toEqual(account)
    expect(pendingChanges(UID)).toBeNull()
    expect(heard).toBe('saved')
  })

  it('shows the account as loaded when everything left over is refused', async () => {
    recordChanges(UID, PLAN, { ...PLAN, sunscreen: true })
    saveAccountChanges.mockRejectedValue(denied())
    open()
    await settled()
    expect(screen).toEqual(PLAN)
    expect(pendingChanges(UID)).toBeNull()
  })

  it('never drops a change made here, also while one left over is being sent', async () => {
    recordChanges(UID, PLAN, { ...PLAN, clockFormat: '24h' })
    let answer = () => {}
    saveAccountChanges.mockImplementationOnce(
      (_uid, changes) =>
        new Promise(resolve => {
          answer = () => resolve((account = applyChanges(account, changes)))
        }),
    )
    const sync = open()
    const save = change(sync, { sunscreen: true })
    saveAccountChanges.mockRejectedValueOnce(denied())
    answer()
    await save
    expect(heard).toMatchObject({ code: 'permission-denied' })
    expect(screen).toMatchObject({ clockFormat: '24h', sunscreen: true })
    expect(pendingChanges(UID)?.to).toMatchObject({ sunscreen: true })
  })

  it('keeps a change that fails in this visit, and tries it again', async () => {
    const sync = open()
    saveAccountChanges.mockRejectedValueOnce(denied())
    await change(sync, { sunscreen: true })
    expect(heard).toMatchObject({ code: 'permission-denied' })
    expect(screen!.sunscreen).toBe(true)
    page.dispatchEvent(new Event('focus'))
    await settled()
    expect(account.sunscreen).toBe(true)
    expect(heard).toBe('saved')
  })

  it('no longer says it failed once another tab has saved the change', async () => {
    const sync = open()
    saveAccountChanges.mockRejectedValueOnce(denied())
    await change(sync, { sunscreen: true })
    clearPendingChanges()
    page.dispatchEvent(new Event('focus'))
    await settled()
    expect(heard).toBe('saved')
    expect(saveAccountChanges).toHaveBeenCalledTimes(1)
  })
})

describe("on this browser's copy of an account that could not be read", () => {
  it('shows the copy, and sends its changes onto the account as it is now', async () => {
    const copy = { ...PLAN, sunscreen: true }
    recordChanges(UID, PLAN, copy)
    account = { ...PLAN, skinType: 'very-fair' }
    connection(false)
    const sync = open(copy, true)
    await settled()
    expect(screen).toEqual(copy)
    await change(sync, { clockFormat: '24h' })
    connection(true)
    await settled()
    expect(account).toEqual({
      ...PLAN,
      skinType: 'very-fair',
      sunscreen: true,
      clockFormat: '24h',
    })
    expect(screen).toEqual(account)
    expect(pendingChanges(UID)).toBeNull()
  })

  it('drops nothing that is refused while the account has not been read', async () => {
    const copy = { ...PLAN, sunscreen: true }
    recordChanges(UID, PLAN, copy)
    saveAccountChanges.mockRejectedValue(denied())
    open(copy, true)
    await settled()
    expect(heard).toMatchObject({ code: 'permission-denied' })
    expect(pendingChanges(UID)?.to).toMatchObject({ sunscreen: true })
  })

  it('tries again by itself until the account answers, then no more', async () => {
    account = { ...PLAN, skinType: 'very-fair' }
    loadFirestorePrefs.mockResolvedValueOnce({ status: 'error', error: new Error('offline') })
    open(PLAN, true)
    await vi.advanceTimersByTimeAsync(UNREAD_RETRY_MS)
    expect(screen).toEqual(PLAN)
    await vi.advanceTimersByTimeAsync(UNREAD_RETRY_MS * 2)
    expect(screen).toEqual(account)
    await vi.advanceTimersByTimeAsync(REFRESH_AFTER_MS * 5)
    expect(loadFirestorePrefs).toHaveBeenCalledTimes(2)
  })

  it('stops trying when the sync stops', async () => {
    open(PLAN, true).stop()
    await vi.advanceTimersByTimeAsync(REFRESH_AFTER_MS)
    expect(loadFirestorePrefs).not.toHaveBeenCalled()
  })

  it('reads the account at the next return, and again after a read that fails', async () => {
    account = { ...PLAN, skinType: 'very-fair' }
    open(PLAN, true)
    loadFirestorePrefs.mockResolvedValueOnce({ status: 'error', error: new Error('unavailable') })
    page.dispatchEvent(new Event('focus'))
    await settled()
    expect(screen).toEqual(PLAN)
    page.dispatchEvent(new Event('focus'))
    await settled()
    expect(screen).toEqual(account)
  })
})

describe('coming back to the app', () => {
  const comeBack = async () => {
    front.dispatchEvent(new Event('visibilitychange'))
    page.dispatchEvent(new Event('focus'))
    await settled()
  }

  it('shows what another device changed, reading the account at most once a minute', async () => {
    open()
    account = { ...account, skinType: 'very-fair' }
    await vi.advanceTimersByTimeAsync(REFRESH_AFTER_MS - 1)
    await comeBack()
    expect(loadFirestorePrefs).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    await comeBack()
    expect(loadFirestorePrefs).toHaveBeenCalledTimes(1)
    expect(screen!.skinType).toBe('very-fair')
    expect(JSON.parse(storage.get(PREFS_KEY)!)).toMatchObject({ skinType: 'very-fair' })
  })

  it('reads nothing while hidden or offline, and leaves the screen alone when that fails', async () => {
    open()
    await vi.advanceTimersByTimeAsync(REFRESH_AFTER_MS)
    front.visibilityState = 'hidden'
    await comeBack()
    front.visibilityState = 'visible'
    connection(false)
    await comeBack()
    expect(loadFirestorePrefs).not.toHaveBeenCalled()
    loadFirestorePrefs.mockResolvedValue({ status: 'error', error: new Error('unavailable') })
    connection(true)
    await settled()
    expect(loadFirestorePrefs).toHaveBeenCalledTimes(1)
    expect(screen).toBe(PLAN)
    expect(heard).toBeUndefined()
  })

  it('says that the account is gone, and stops', async () => {
    const sync = open()
    await vi.advanceTimersByTimeAsync(REFRESH_AFTER_MS)
    loadFirestorePrefs.mockResolvedValue({ status: 'missing' })
    await comeBack()
    expect(heard).toBe('gone')
    await change(sync, { sunscreen: true })
    expect(saveAccountChanges).not.toHaveBeenCalled()
  })

  it('says so too when a save finds the account gone, and shows nothing saved', async () => {
    const sync = open()
    saveAccountChanges.mockResolvedValue(null)
    await change(sync, { sunscreen: true })
    expect(heard).toBe('gone')
    expect(saveAccountChanges).toHaveBeenCalledTimes(1)
  })

  it('never shows an answer read before a save over it', async () => {
    const sync = open()
    await vi.advanceTimersByTimeAsync(REFRESH_AFTER_MS)
    const old = account
    let answer = () => {}
    loadFirestorePrefs.mockReturnValueOnce(
      new Promise(resolve => (answer = () => resolve({ status: 'found', prefs: old }))),
    )
    await comeBack()
    await change(sync, { sunscreen: true })
    answer()
    await settled()
    expect(screen!.sunscreen).toBe(true)
  })

  it('once stopped, sends and reads nothing, but keeps a change for the next sync', async () => {
    const sync = open()
    sync.stop()
    await vi.advanceTimersByTimeAsync(REFRESH_AFTER_MS)
    await comeBack()
    await change(sync, { sunscreen: true })
    expect(loadFirestorePrefs).not.toHaveBeenCalled()
    expect(saveAccountChanges).not.toHaveBeenCalled()
    expect(open().prefs.sunscreen).toBe(true)
    await settled()
    expect(account.sunscreen).toBe(true)
  })
})
