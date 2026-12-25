import { groupMembers } from '@solara/core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultPrefs } from './local-prefs'
import {
  applyChanges,
  clearPendingChanges,
  nextChanges,
  PENDING_CHANGES_KEY,
  pendingChanges,
  recordChanges,
  resumeChanges,
  sameValue,
  settleChanges,
  type PendingChanges,
} from './pending-changes'
import { normalizePrefs } from './prefs'
import { removeProfilePatch, saveProfilePatch } from './profile-patches'
import { activeProfile, defaultProfile, selectProfile, toggleGroupMemberPatch } from './profiles'
import type { Location, SkinType, UserPreferences } from './types'

const UID = 'ana'
const LA: Location = { lat: 34.05, lon: -118.24, city: 'Los Angeles', region: 'CA' }
const place = (lat: number, city: string): Location => ({ lat, lon: 1, city, region: '' })
const activity = (id: string, name = id) => ({
  id,
  name,
  icon: '🏃',
  durationMins: 30,
  maxUV: 4,
  sunscreen: false,
})
const ME = { id: 'me', name: 'Me', skinType: 'fair', icon: '🧑' } as const
const KID = { id: 'kid', name: 'Kid', skinType: 'medium', icon: '🧒' } as const

function plan(extra: Partial<UserPreferences> = {}): UserPreferences {
  return { ...defaultPrefs(LA), uid: UID, tier: 'free', skinType: 'fair', ...extra }
}

/** Records `patch` as made to `before` in this browser. */
function change(before: UserPreferences, patch: Partial<UserPreferences>) {
  const after = { ...before, ...patch }
  recordChanges(UID, before, after)
  return after
}

/** The settings that differ, and so are written. */
const fields = ({ from, to }: PendingChanges) =>
  (Object.keys({ ...from, ...to }) as (keyof UserPreferences)[])
    .filter(field => !sameValue(from[field], to[field]))
    .sort()

/** `account` once everything waiting is saved to it, in as many writes as that takes. */
function send(account: UserPreferences, sent: string[][] = []) {
  for (let next = nextChanges(UID); next; next = nextChanges(UID)) {
    account = applyChanges(account, next)
    sent.push(fields(next))
    settleChanges(UID, next)
  }
  return account
}

/** The account after `patch` made to `seen` here is saved onto what it holds by now. */
function saved(seen: UserPreferences, patch: Partial<UserPreferences>, now: UserPreferences) {
  change(seen, patch)
  return send(now)
}

const ids = (list: { id: string }[] | undefined) => list?.map(entry => entry.id)

const storage = new Map<string, string>()

beforeEach(() => {
  storage.clear()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
    removeItem: (key: string) => void storage.delete(key),
  })
  clearPendingChanges()
})

describe('recording changes', () => {
  it('counts the settings that changed and nothing else, for their own account', () => {
    change(plan(), { clockFormat: '24h' })
    expect(fields(pendingChanges(UID)!)).toEqual(['clockFormat'])
    expect(pendingChanges('ben')).toBeNull()
  })

  it('keeps nothing when nothing changed, whatever the order of the keys', () => {
    const { lat, lon, city, region } = LA
    change(plan(), { location: { region, city, lon, lat, timezone: undefined } })
    expect(pendingChanges(UID)).toBeNull()
    expect(storage.size).toBe(0)
  })

  it('keeps nothing once a change is taken back', () => {
    change(change(plan(), { sunscreen: true }), { sunscreen: false })
    expect(pendingChanges(UID)).toBeNull()
    expect(storage.size).toBe(0)
  })

  it('joins a second change to the first', () => {
    const one = plan({ activities: [activity('run')] })
    change(one, { activities: [...one.activities, activity('swim')] })
    // Another tab of this browser, still showing the first plan.
    change(one, { activities: [...one.activities, activity('hike')] })
    expect(ids(send(one).activities)).toEqual(['run', 'hike', 'swim'])
  })

  it('keeps them for this page when the browser refuses to store them', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new DOMException('full', 'QuotaExceededError')
      },
      removeItem: () => {},
    })
    change(plan(), { sunscreen: true })
    expect(fields(pendingChanges(UID)!)).toEqual(['sunscreen'])
  })

  it('ignores anything in storage that is not a change to a setting', () => {
    for (const stored of ['not json', '7', JSON.stringify({ uid: UID, from: plan(), to: {} })]) {
      storage.set(PENDING_CHANGES_KEY, stored)
      expect(pendingChanges(UID)).toBeNull()
    }
    // The plan and the account's id are the server's.
    const to = { ...plan(), tier: 'paid', uid: 'ben', skinType: 'purple' }
    storage.set(PENDING_CHANGES_KEY, JSON.stringify({ uid: UID, from: plan(), to }))
    expect(pendingChanges(UID)).toBeNull()
  })

  it('counts what is done after reopening to what another device added meanwhile', () => {
    change(plan(), { sunscreen: true })
    const loaded = plan({ activities: [activity('yoga')] })
    const shown = resumeChanges(UID, loaded)
    expect(shown).toMatchObject({ sunscreen: true, activities: [{ id: 'yoga' }] })
    change(shown, { activities: [] })
    expect(send(loaded)).toMatchObject({ sunscreen: true, activities: [] })
  })

  it('keeps nothing on reopening when the account has the changes by now', () => {
    change(plan(), { sunscreen: true })
    const loaded = plan({ sunscreen: true, clockFormat: '24h' })
    expect(resumeChanges(UID, loaded)).toEqual(loaded)
    expect(storage.size).toBe(0)
  })
})

describe('saving them onto the account as it is now', () => {
  it('leaves what another device changed alone', () => {
    const now = plan({ skinType: 'very-fair', activities: [activity('hike')], language: 'es' })
    expect(saved(plan(), { clockFormat: '24h' }, now)).toEqual({ ...now, clockFormat: '24h' })
  })

  it('adds, edits and removes entries of a list without touching the others', () => {
    const [run, swim, golf] = [activity('run'), activity('swim'), activity('golf')]
    const seen = plan({ tier: 'paid', activities: [run, swim, golf] })
    const now = {
      ...seen,
      activities: [run, { ...swim, maxUV: 2 }, golf, activity('yoga')],
    }
    const here = [{ ...run, name: 'Long run' }, swim, activity('hike')]
    expect(saved(seen, { activities: here }, now).activities).toEqual([
      { ...run, name: 'Long run' },
      { ...swim, maxUV: 2 },
      activity('hike'),
      activity('yoga'),
    ])
  })

  it('leaves out an entry removed elsewhere, unless it was edited here', () => {
    const [run, swim] = [activity('run'), activity('swim')]
    const seen = plan({ activities: [run, swim] })
    const now = { ...seen, activities: [] }
    const here = [run, { ...swim, maxUV: 2 }]
    expect(ids(saved(seen, { activities: here }, now).activities)).toEqual(['swim'])
  })

  it('knows a saved place by its position, and a suggestion by its name', () => {
    const [rome, oslo] = [place(41, 'Rome'), place(59, 'Oslo')]
    const seen = plan({ savedLocations: [rome], hiddenActivitySuggestionIds: ['run'] })
    const now = {
      ...seen,
      savedLocations: [{ ...rome, timezone: 'Europe/Rome' }],
      hiddenActivitySuggestionIds: ['run', 'swim'],
    }
    const after = saved(
      seen,
      { savedLocations: [rome, oslo], hiddenActivitySuggestionIds: [] },
      now,
    )
    expect(after.savedLocations).toEqual([{ ...rome, timezone: 'Europe/Rome' }, oslo])
    expect(after.hiddenActivitySuggestionIds).toEqual(['swim'])
  })

  it("stays within the plan's cap, keeping what the account holds", () => {
    const [run, swim, hike] = [activity('run'), activity('swim'), activity('hike')]
    const seen = plan({ activities: [run, swim] })
    const now = { ...seen, activities: [run, swim, activity('yoga')] }
    expect(ids(saved(seen, { activities: [run, swim, hike] }, now).activities)).toEqual([
      'run',
      'swim',
      'yoga',
    ])
    // Also when the entry over the cap is one edited here and removed elsewhere.
    const full = { ...seen, activities: [run, activity('yoga'), hike] }
    const edited = [run, { ...swim, maxUV: 2 }]
    expect(ids(saved(seen, { activities: edited }, full).activities)).toEqual([
      'run',
      'yoga',
      'hike',
    ])
  })

  it('lets an account back on Free keep and edit its longer lists', () => {
    const list = ['a', 'b', 'c', 'd', 'e'].map(id => activity(id))
    const seen = plan({ activities: list })
    const here = [{ ...list[0]!, maxUV: 2 }, ...list.slice(2)]
    expect(saved(seen, { activities: here }, seen).activities).toEqual(here)
  })

  it('puts someone added here in the group, and takes someone else out of it', () => {
    const zoe = { ...KID, id: 'zoe', name: 'Zoe' }
    const seen = plan({ tier: 'paid', profiles: [ME, KID], groupMode: true })
    const added = change(seen, { profiles: [ME, KID, zoe] })
    const ada = { ...KID, id: 'ada', name: 'Ada' }
    const now = { ...seen, profiles: [ME, KID, ada] }
    expect(saved(added, toggleGroupMemberPatch(added, 'kid'), now)).toMatchObject({
      profiles: [ME, KID, zoe, ada],
      groupProfileIds: ['me', 'zoe', 'ada'],
    })
  })

  it('keeps both people out of the group whom two devices took out', () => {
    // Unset, the group is everyone (planningFor in @solara/core).
    const zoe = { ...KID, id: 'zoe', name: 'Zoe' }
    const seen = plan({ tier: 'paid', profiles: [ME, KID, zoe], groupMode: true })
    const here = { groupProfileIds: ['me', 'zoe'] }
    expect(saved(seen, here, { ...seen, groupProfileIds: ['me', 'kid'] }).groupProfileIds).toEqual([
      'me',
    ])
    // And someone added elsewhere meanwhile is in it.
    const ada = { ...KID, id: 'ada', name: 'Ada' }
    const now = { ...seen, profiles: [ME, KID, zoe, ada] }
    expect(saved(seen, here, now).groupProfileIds).toEqual(['me', 'zoe', 'ada'])
  })

  it('removes the last profile, but not one added elsewhere', () => {
    const seen = plan({ tier: 'paid', profiles: [KID], activeProfileId: 'kid' })
    const none = { profiles: undefined, activeProfileId: undefined }
    expect(saved(seen, none, seen).profiles).toEqual([])
    expect(ids(saved(seen, none, { ...seen, profiles: [KID, ME] }).profiles)).toEqual(['me'])
  })
})

describe('the skin type and the person it is for', () => {
  const family = plan({ tier: 'paid', profiles: [ME, KID], activeProfileId: 'me' })
  const kidPicked = { ...family, activeProfileId: 'kid', skinType: KID.skinType }

  it('go together when Settings sets a skin type and another device picks someone else', () => {
    expect(saved(family, { skinType: 'dark' }, kidPicked)).toMatchObject({
      activeProfileId: 'me',
      skinType: 'dark',
    })
  })

  it('are those of "Me" when no one was saved here yet', () => {
    const alone = plan()
    expect(saved(alone, { skinType: 'olive' }, alone).skinType).toBe('olive')
    // Another device saved "Me" and the kid meanwhile, and picked the kid.
    expect(saved(alone, { skinType: 'olive' }, kidPicked)).toMatchObject({
      profiles: [{ ...ME, skinType: 'olive' }, KID],
      activeProfileId: 'kid',
      skinType: KID.skinType,
    })
  })

  it('go back to "Me" when two devices removed everyone between them', () => {
    const now = { ...kidPicked, profiles: [KID] }
    expect(saved(family, { profiles: [ME] }, now)).toMatchObject({
      profiles: [],
      skinType: ME.skinType,
    })
  })

  it("uses a person's skin type as the account has it, not as this screen last saw it", () => {
    const now = { ...kidPicked, profiles: [{ ...ME, skinType: 'very-fair' as const }, KID] }
    const pick = { activeProfileId: 'me', skinType: ME.skinType }
    expect(saved(kidPicked, pick, now)).toMatchObject({
      activeProfileId: 'me',
      skinType: 'very-fair',
    })
  })

  it('follow an edit made here to the person another device picked', () => {
    const profiles = [ME, { ...KID, skinType: 'very-fair' as const }]
    expect(saved(family, { profiles }, kidPicked)).toMatchObject({
      activeProfileId: 'kid',
      skinType: 'very-fair',
    })
  })

  it('fall back to the first person when the one picked elsewhere is removed here', () => {
    expect(saved(family, { profiles: [ME] }, kidPicked).skinType).toBe(ME.skinType)
  })

  it("keep the account's skin type when a stale device saves the first profiles", () => {
    // Adding someone also saves the implicit "Me", here with the skin type from before.
    const stale = plan({ tier: 'paid' })
    const profiles = [defaultProfile('fair'), KID]
    const olive = { ...stale, skinType: 'olive' as const }
    expect(saved(stale, { profiles }, olive)).toMatchObject({
      skinType: 'olive',
      profiles: [{ id: 'me', skinType: 'olive' }, KID],
    })
  })

  it('keep "Me" when every profile was removed elsewhere and one is edited here', () => {
    const now = { ...family, profiles: [], activeProfileId: undefined, skinType: 'olive' as const }
    const maya = { ...KID, name: 'Maya' }
    expect(saved(family, { profiles: [ME, maya] }, now)).toMatchObject({
      skinType: 'olive',
      profiles: [{ id: 'me', skinType: 'olive' }, maya],
    })
  })

  it('stay as the account has them when the person picked here is gone from it', () => {
    const zoe = { ...KID, id: 'zoe', name: 'Zoe', skinType: 'very-fair' as const }
    const now = {
      ...family,
      profiles: [KID, zoe],
      activeProfileId: 'zoe',
      skinType: 'very-fair' as const,
    }
    for (const patch of [
      { skinType: 'dark' },
      { activeProfileId: 'me', skinType: 'fair' },
    ] as const) {
      const seen = 'activeProfileId' in patch ? kidPicked : family
      expect(saved(seen, patch, now)).toMatchObject({
        activeProfileId: 'zoe',
        skinType: 'very-fair',
      })
    }
  })

  it('are those of the "Me" saved elsewhere once the last profile is removed here', () => {
    const seen = plan({
      tier: 'paid',
      profiles: [KID],
      activeProfileId: 'kid',
      skinType: KID.skinType,
    })
    const none = { profiles: undefined, activeProfileId: undefined }
    expect(saved(seen, none, seen)).toMatchObject({ profiles: [], skinType: KID.skinType })
    expect(saved(seen, none, { ...seen, profiles: [KID, ME] })).toMatchObject({
      profiles: [ME],
      skinType: ME.skinType,
    })
  })

  it('stay as set when someone else is renamed', () => {
    const now = { ...family, skinType: 'olive' as const }
    const profiles = [ME, { ...KID, name: 'Maya' }]
    expect(saved(now, { profiles }, now)).toMatchObject({ skinType: 'olive', profiles })
  })

  it('forget a skin type set in Settings once someone else is picked', () => {
    const olive = change(family, { skinType: 'olive' })
    expect(saved(olive, { activeProfileId: 'kid', skinType: KID.skinType }, family)).toMatchObject({
      activeProfileId: 'kid',
      skinType: KID.skinType,
    })
  })
})

describe('sending', () => {
  it('writes each long list on its own, the people with what is about them, then the rest', () => {
    const seen = plan({ tier: 'paid' })
    const after = change(seen, {
      activities: [activity('run')],
      savedLocations: [place(59, 'Oslo')],
      profiles: [ME, KID],
      activeProfileId: 'kid',
      skinType: KID.skinType,
      sunscreen: true,
      clockFormat: '24h',
    })
    const sent: string[][] = []
    expect(send(seen, sent)).toEqual(after)
    expect(sent).toEqual([
      ['activities'],
      ['savedLocations'],
      ['activeProfileId', 'profiles', 'skinType'],
      ['clockFormat', 'sunscreen'],
    ])
    expect(storage.size).toBe(0)
  })

  it('keeps a change made while the one before it was being saved', () => {
    const seen = plan()
    const shown = change(seen, { activities: [activity('run')], sunscreen: true })
    const first = nextChanges(UID)!
    change(shown, { activities: [activity('run'), activity('swim')] })
    settleChanges(UID, first)
    // Someone else removed the first one meanwhile: only the second is added.
    expect(send(seen)).toMatchObject({ activities: [{ id: 'swim' }], sunscreen: true })
  })

  it("never touches another account's changes", () => {
    change(plan(), { sunscreen: true })
    const sent = nextChanges(UID)!
    clearPendingChanges()
    recordChanges('ben', plan(), plan({ clockFormat: '24h' }))
    settleChanges(UID, sent)
    expect(fields(pendingChanges('ben')!)).toEqual(['clockFormat'])
  })
})

describe('any run of edits made offline', () => {
  const SKINS: SkinType[] = ['very-fair', 'fair', 'medium', 'olive', 'dark']
  /** The same numbers for the same seed, so a failure can be run again. */
  function numbers(seed: number) {
    let state = seed
    return (below: number) => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      return Math.floor((state / 2 ** 32) * below)
    }
  }

  /** Changes a plan `count` times as the header and Settings do; `made` hears of each. */
  function edit(
    start: UserPreferences,
    count: number,
    pick: (below: number) => number,
    made: (before: UserPreferences, after: UserPreferences) => void = () => {},
  ) {
    let shown = start
    for (let i = 0; i < count; i++) {
      const people = shown.profiles ?? [defaultProfile(shown.skinType)]
      const person = people[pick(people.length)]!
      const skinType = SKINS[pick(5)]!
      const added = { id: `p${pick(1e9)}`, name: 'New', skinType }
      const edits: (() => Partial<UserPreferences>)[] = [
        () => (people.length < 6 ? saveProfilePatch(shown, added) : {}),
        () => saveProfilePatch(shown, { ...person, skinType }),
        () => removeProfilePatch(shown, person.id),
        () => selectProfile(person),
        () => (shown.profiles ? toggleGroupMemberPatch(shown, person.id) : {}),
        () => ({ skinType }),
        () => ({ activities: [...shown.activities.slice(pick(2)), activity(added.id)].slice(-9) }),
      ]
      const after = { ...shown, ...edits[pick(edits.length)]!() }
      made(shown, after)
      shown = after
    }
    return shown
  }

  /** What a plan comes to, however it is stored. */
  function meaning(prefs: UserPreferences) {
    const { profiles, activities, skinType } = normalizePrefs(prefs)!
    const group = groupMembers(prefs).map(p => p.id)
    return { profiles, activities, skinType, group, person: activeProfile(prefs).id }
  }

  const record = (before: UserPreferences, after: UserPreferences) =>
    recordChanges(UID, before, after)
  const seeds = Array.from({ length: 400 }, (_, i) => i + 1)

  it('shows on reopening, and is saved, as it was on screen', () => {
    for (const seed of seeds) {
      const pick = numbers(seed)
      const account = normalizePrefs(edit(plan({ tier: 'paid' }), pick(6), pick))!
      const shown = meaning(edit(account, 1 + pick(6), pick, record))
      expect(meaning(resumeChanges(UID, account)), `reopened, seed ${seed}`).toEqual(shown)
      expect(meaning(send(account)), `saved, seed ${seed}`).toEqual(shown)
    }
  })

  it('never gives anyone a skin type they had on neither device', () => {
    for (const seed of seeds) {
      const pick = numbers(seed)
      const plans: UserPreferences[] = []
      const seen = (_before: UserPreferences, after: UserPreferences) => plans.push(after)
      const start = normalizePrefs(edit(plan({ tier: 'paid' }), pick(6), pick))!
      edit(start, 1 + pick(4), pick, (before, after) => {
        record(before, after)
        seen(before, after)
      })
      const end = send(edit(start, 1 + pick(4), pick, seen))
      const person = activeProfile(end).id
      const theirs = [start, ...plans].flatMap(prefs => [
        ...(prefs.profiles ?? []).filter(p => p.id === person).map(p => p.skinType),
        ...(activeProfile(prefs).id === person ? [prefs.skinType] : []),
      ])
      expect(theirs, `seed ${seed}`).toContain(end.skinType)
    }
  })
})
