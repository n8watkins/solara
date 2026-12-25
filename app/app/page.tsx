'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import App from '@/components/App'
import { AccountLoading } from '@/components/AccountStatus'
import {
  initialMessagesReady,
  loadInitialMessages,
  localizeTitle,
  subscribeMessages,
} from '@/lib/i18n'
import { PREVIEW_KEY, previewTab } from '@/lib/preview-switch'

// The app (guest or signed in). Client-only: it reads the browser's auth session,
// the guest plan and the clock, none of which exist at build time, so the exported
// page shows the loading screen (which also keeps the footer below the fold instead
// of jumping down) and the app renders right after hydration. App is imported
// statically, so its code downloads with the page's own scripts instead of after
// them (a lazy import would add a round trip before anything shows).
const noSubscription = () => () => {}

// The page's language starts with the page's own scripts: English at once, another
// language once its opening screen's text has arrived (lib/i18n.ts).
// A design preview tab (lib/preview-switch.ts) gets its own storage and parts first.
const previewStart =
  previewTab && import('@/lib/preview/start').then(module => module.startPreview(previewTab!))
if (typeof window !== 'undefined' && !previewStart) void loadInitialMessages().catch(() => {})

/** The preview could not start: the normal app instead, from a fresh page load. */
function leavePreview(error: unknown) {
  console.error('Could not start the preview:', error)
  window.sessionStorage.removeItem(PREVIEW_KEY)
  window.location.replace('/app/')
}

export default function AppPage() {
  const inBrowser = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  )
  const messagesReady = useSyncExternalStore(subscribeMessages, initialMessagesReady, () => false)
  const [started, setStarted] = useState(!previewStart)
  useEffect(() => {
    previewStart?.then(() => setStarted(true), leavePreview)
  }, [])
  useEffect(() => {
    if (messagesReady) localizeTitle()
  }, [messagesReady])
  return inBrowser && messagesReady && started ? <App /> : <AccountLoading />
}
