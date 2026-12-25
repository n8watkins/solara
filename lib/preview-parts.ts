// The design preview's parts (lib/preview-switch.ts), put here by lib/preview/start.ts
// before the app first renders. Null in the normal app, which never downloads them.
import type { ComponentType } from 'react'
import type { RightNowProps } from '@/components/preview/RightNow'

export interface PreviewParts {
  /** The direct answer at the top of the dashboard. */
  RightNow: ComponentType<RightNowProps>
  /** The dashboard preview also shows tomorrow, as a free account does. */
  tomorrow: boolean
}

export const preview: { parts: PreviewParts | null } = { parts: null }
