'use client'
import { useEffect, useState } from 'react'
import { onForegroundMessage } from '@/lib/notifications'
import AppNotice from './AppNotice'
import t from '@/messages/app'
import m from '@/messages/settings'

/**
 * Says that the morning summary arrived while the app is open, when the browser shows no
 * notification of its own. For a signed-in account; it stays until it is dismissed.
 */
export default function MorningSummaryNotice() {
  const [arrived, setArrived] = useState(false)
  useEffect(() => onForegroundMessage(() => setArrived(true)), [])
  if (!arrived) return null
  return (
    <AppNotice
      tone="notice"
      role="status"
      icon="🔔"
      action={{ label: t.dismiss, onClick: () => setArrived(false) }}
    >
      {m.morningSummaryReady}
    </AppNotice>
  )
}
