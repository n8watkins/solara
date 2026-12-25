'use client'
import { CalendarDays, Sun, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import clsx from 'clsx'
import { focusLost } from '@/lib/focus'
import m from '@/messages/app'

export type AppView = 'dashboard' | 'calendar'

// Labels are read when drawn, in the page's language.
const VIEWS: { id: AppView; label: () => string; heading: () => string; Icon: LucideIcon }[] = [
  {
    id: 'dashboard',
    label: () => m.viewDashboard,
    heading: () => m.viewDashboardHeading,
    Icon: Sun,
  },
  {
    id: 'calendar',
    label: () => m.viewCalendar,
    heading: () => m.viewCalendarHeading,
    Icon: CalendarDays,
  },
]

interface Props {
  /** The page header (normally `<Header>`), kept sticky together with the view tabs. */
  header: ReactNode
  view: AppView
  /** Shows the Dashboard / Calendar tabs. Omit to hide them. */
  onViewChange?: (view: AppView) => void
  /** On arrival, starts at the top with focus on the page's heading: it replaced another screen. */
  focusHeading?: boolean
  children: ReactNode
  /** Rendered after the main column, outside it (dev panels, modals). */
  after?: ReactNode
}

/**
 * The signed-in app frame: sticky header and view tabs over a centered main
 * column that widens for the calendar. Shared by components/App.tsx and the UI
 * harness so screenshots always show the real layout.
 */
export default function AppShell({
  header,
  view,
  onViewChange,
  focusHeading = false,
  children,
  after,
}: Props) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!focusHeading) return
    // The page keeps the scroll of the screen before it; the day's answer is at the top.
    window.scrollTo(0, 0)
    if (focusLost()) headingRef.current?.focus({ preventScroll: true })
  }, [focusHeading])
  return (
    <div className="min-h-screen bg-surface">
      {/* Always in view, so focus on its controls must not scroll the page to make the room that
          html's scroll-padding-top (app/globals.css) keeps above everything else. A dialog
          opened from it covers the window and scrolls on its own. */}
      <div className="sticky top-0 z-40 [&_:not(dialog_*)]:-scroll-mt-(--header-room)">
        {header}
        {onViewChange && (
          <div className="border-b-[0.5px] border-line-strong bg-surface-card">
            <div className="mx-auto flex max-w-[56.25rem] px-4 lg:max-w-[77.5rem]">
              {VIEWS.map(({ id, label, Icon }) => (
                <button
                  key={id}
                  onClick={() => onViewChange(id)}
                  aria-current={view === id ? 'page' : undefined}
                  className={clsx(
                    'flex items-center gap-1.5 border-b-2 px-4 py-[11px] text-13 font-medium capitalize transition-colors duration-150 tight:grow tight:justify-center tight:px-1',
                    view === id
                      ? 'border-accent text-accent forced-colors:border-[Highlight]'
                      : 'border-transparent text-ink-3 forced-colors:border-[Canvas]',
                  )}
                >
                  <Icon size={15} className="shrink-0 max-[11rem]:hidden" />
                  {label()}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
      <main className="mx-auto max-w-[56.25rem] px-4 py-6 lg:max-w-[77.5rem]">
        {/* The page's one h1 names the view for assistive tech; the header and the
            active tab already say where you are visually, so it is not drawn. */}
        <h1 ref={headingRef} tabIndex={-1} className="sr-only outline-none">
          {VIEWS.find(v => v.id === view)?.heading()}
        </h1>
        {children}
      </main>
      {after}
    </div>
  )
}
