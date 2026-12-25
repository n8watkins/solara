import { afterEach, describe, expect, it, vi } from 'vitest'
import { PREVIEW_PREFIX, installStorage, previewStorage } from './preview/storage'

/** A Storage in memory, as a browser's. */
function memoryStorage(entries: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(entries))
  return {
    get length() {
      return map.size
    },
    key: i => [...map.keys()][i] ?? null,
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: key => void map.delete(key),
    clear: () => map.clear(),
  }
}

/** Loads the switch as a page at `path` in a tab with `session` does. */
async function tabAt(path: string, session = memoryStorage()) {
  const url = new URL(path, 'https://solara.example')
  vi.stubGlobal('window', { location: url, sessionStorage: session })
  vi.resetModules()
  return (await import('./preview-switch')).previewTab
}

afterEach(() => vi.unstubAllGlobals())

describe('the preview switch', () => {
  it('is off at the normal address and for anything it does not know', async () => {
    expect(await tabAt('/app/')).toBeNull()
    expect(await tabAt('/app/?city=lima')).toBeNull()
    expect(await tabAt('/app/?preview=1')).toBeNull()
    // Another page neither starts it nor leaves a trace.
    const session = memoryStorage()
    expect(await tabAt('/?preview=setup', session)).toBeNull()
    expect(session.length).toBe(0)
  })

  it('stays on in the tab until it is switched off', async () => {
    const session = memoryStorage()
    expect(await tabAt('/app/?preview=dashboard', session)).toBe('dashboard')
    expect(await tabAt('/app/', session)).toBe('dashboard')
    expect(await tabAt('/app/?preview=setup', session)).toBe('setup')
    expect(await tabAt('/app/?preview=off', session)).toBeNull()
    expect(await tabAt('/app/', session)).toBeNull()
  })

  it('is off on the server and with storage blocked', async () => {
    vi.resetModules()
    expect((await import('./preview-switch')).previewTab).toBeNull()
    const blocked = {
      get sessionStorage(): Storage {
        throw new DOMException('Blocked', 'SecurityError')
      },
      location: new URL('https://solara.example/app/?preview=setup'),
    }
    vi.stubGlobal('window', blocked)
    vi.resetModules()
    expect((await import('./preview-switch')).previewTab).toBeNull()
  })
})

describe('the preview storage', () => {
  it('keeps everything under its prefix and out of the real storage', () => {
    const session = memoryStorage({ other: 'kept' })
    const real = memoryStorage({ solara_guest: 'mine' })
    const page = { localStorage: real }
    vi.stubGlobal('window', page)
    installStorage(previewStorage(session))

    window.localStorage.setItem('solara_guest', 'preview')
    window.localStorage.setItem('solara_theme', 'dark')
    expect(window.localStorage.getItem('solara_guest')).toBe('preview')
    expect(window.localStorage.length).toBe(2)
    expect(window.localStorage.key(1)).toBe('solara_theme')
    expect(session.getItem(`${PREVIEW_PREFIX}solara_theme`)).toBe('dark')

    window.localStorage.removeItem('solara_theme')
    expect(window.localStorage.getItem('solara_theme')).toBeNull()
    window.localStorage.clear()
    expect(window.localStorage.length).toBe(0)
    expect(session.getItem('other')).toBe('kept')
    expect(real.getItem('solara_guest')).toBe('mine')
  })

  it('refuses to start where the browser keeps the real storage', () => {
    const page = {}
    Object.defineProperty(page, 'localStorage', { value: memoryStorage(), configurable: false })
    vi.stubGlobal('window', page)
    expect(() => installStorage(previewStorage(memoryStorage()))).toThrow()
  })
})
