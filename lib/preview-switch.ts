// Whether this tab shows the design preview (the "right now" dashboard and the shorter
// setup, ROADMAP item 61). It is asked for by address and linked nowhere:
//   /app/?preview=setup      starts setup from the beginning
//   /app/?preview=dashboard  opens the dashboard on a copy of the plan in this browser
//   /app/?preview=off        goes back to the normal app
// The tab keeps the choice (sessionStorage), so it stays in the preview while moving
// around the site. Only this small check is part of the first load: everything the
// preview shows loads on demand (lib/preview/start.ts).
export const PREVIEW_PARAM = 'preview'
export const PREVIEW_KEY = 'solara_preview'

export type Preview = 'setup' | 'dashboard'

function readPreview(): Preview | null {
  try {
    if (!window.location.pathname.startsWith('/app/')) return null
    const asked = new URLSearchParams(window.location.search).get(PREVIEW_PARAM)
    if (asked) window.sessionStorage.setItem(PREVIEW_KEY, asked)
    const kept = window.sessionStorage.getItem(PREVIEW_KEY)
    return kept === 'setup' || kept === 'dashboard' ? kept : null
  } catch {
    // On the server, or with storage blocked: the normal app.
    return null
  }
}

/** The preview this tab shows, read once as the page loads; null in the normal app. */
export const previewTab: Preview | null = readPreview()
