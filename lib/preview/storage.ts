// The design preview's own storage (lib/preview-switch.ts): everything the app keeps in
// localStorage goes to this tab's sessionStorage under a prefix instead, so nothing done
// in the preview can change the plan, the account copy or the settings kept in this
// browser, and it is all gone when the tab closes.

export const PREVIEW_PREFIX = 'solara_preview:'

/** A Storage that keeps its keys in `session` under PREVIEW_PREFIX. */
export function previewStorage(session: Storage): Storage {
  const keys = () =>
    Array.from({ length: session.length }, (_, i) => session.key(i))
      .filter((key): key is string => !!key?.startsWith(PREVIEW_PREFIX))
      .map(key => key.slice(PREVIEW_PREFIX.length))
  return {
    get length() {
      return keys().length
    },
    key: index => keys()[index] ?? null,
    getItem: key => session.getItem(PREVIEW_PREFIX + key),
    setItem: (key, value) => session.setItem(PREVIEW_PREFIX + key, value),
    removeItem: key => session.removeItem(PREVIEW_PREFIX + key),
    clear: () => {
      for (const key of keys()) session.removeItem(PREVIEW_PREFIX + key)
    },
  }
}

/**
 * Makes `window.localStorage` be `store` until the page closes. Throws when the browser
 * does not allow it: the preview must then not start, as it would write to the real one.
 */
export function installStorage(store: Storage): void {
  Object.defineProperty(window, 'localStorage', { configurable: true, get: () => store })
  if (window.localStorage !== store) throw new Error('The preview needs storage of its own')
}
