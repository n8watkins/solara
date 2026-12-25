import type { Metadata, Viewport } from 'next'
import './globals.css'
import { inter } from './fonts'
import AnalyticsConsent from '@/components/AnalyticsConsent'
import ThemeInit from '@/components/ThemeInit'
import { ANALYTICS_CONSENT_INIT_SCRIPT, isAnalyticsMeasurementId } from '@/lib/analytics-consent'
import StaticText, { StaticLink } from '@/components/StaticText'
import { LANGUAGE_INIT_SCRIPT } from '@/lib/i18n'
import { IS_STAGING, SITE_URL } from '@/lib/site'
import * as staticText from '@/messages/static'
import { THEME_INIT_SCRIPT } from '@/lib/theme'

// Refuse anything that is not a plain GA4 measurement id: it ends up in the
// gtag.js URL and GA config, and a malformed env value should disable analytics.
const RAW_GA_ID = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID
const GA_ID = isAnalyticsMeasurementId(RAW_GA_ID) ? RAW_GA_ID : undefined

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Solara: Plan around UV',
  description:
    'Forecast-based, lower-UV activity planning personalized for your skin profile and location.',
  applicationName: 'Solara',
  // Pages that set their own robots (share links, the 404 page) keep them.
  ...(IS_STAGING && { robots: { index: false, follow: false } }),
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icon-192.png',
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: 'Solara: Plan around UV',
    description: 'Forecast-based, lower-UV activity planning for your skin profile and location.',
    type: 'website',
    siteName: 'Solara',
    images: [
      { url: '/og-image.png', width: 1200, height: 630, alt: 'Solara lower-UV activity planner' },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Solara: Plan around UV',
    description: 'Forecast-based, lower-UV activity planning for your skin profile and location.',
    images: ['/og-image.png'],
  },
}

// The legal pages in each language (lib/page-language.ts); every page links the one in
// its own language.
const PRIVACY = { en: '/privacy/', es: '/es/privacy/' } as const
const TERMS = { en: '/terms/', es: '/es/terms/' } as const

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F97316' },
    { media: '(prefers-color-scheme: dark)', color: '#111010' },
  ],
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The head script sets the `dark` class before React hydrates, so the class
    // attribute legitimately differs from the server markup.
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        {/* Android's text size setting reaches a page only when it asks: 1rem then follows
            it, as it already follows a desktop browser's font size. */}
        <meta name="text-scale" content="scale" />
        {/* Blocking on purpose: applies the theme before first paint (no flash). */}
        <script data-static="" dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        {/* Blocking too: sets <html lang> to the page's language before first paint. */}
        <script data-static="" dangerouslySetInnerHTML={{ __html: LANGUAGE_INIT_SCRIPT }} />
        {/* Blocking too: lays out the in-flow consent banner from the first frame. */}
        {GA_ID && (
          <script
            data-static=""
            dangerouslySetInnerHTML={{ __html: ANALYTICS_CONSENT_INIT_SCRIPT }}
          />
        )}
      </head>
      <body>
        <AnalyticsConsent
          measurementId={GA_ID}
          // Drawn here on the server, so the words travel in the page, not the script.
          copy={{
            title: <StaticText text={staticText.consentTitle} />,
            long: <StaticText text={staticText.consentLong} />,
            short: <StaticText text={staticText.consentShort} />,
            privacy: <StaticLink href={PRIVACY} text={staticText.consentPrivacy} />,
            allow: <StaticText text={staticText.consentAllow} />,
            notNow: <StaticText text={staticText.consentNotNow} />,
          }}
        />
        <ThemeInit />
        {children}
        {/* Never the browser's scroll anchor: while a screen is loading it is the only thing
        that stays, and the page would follow it to the bottom as the content arrives. */}
        <footer className="bg-surface px-4 py-5 text-center text-12 text-ink-3 [overflow-anchor:none]">
          <StaticLink href={PRIVACY} text={staticText.footerPrivacy} className="text-inherit" />
          <span aria-hidden="true"> · </span>
          <StaticLink href={TERMS} text={staticText.footerTerms} className="text-inherit" />
          <span aria-hidden="true"> · </span>
          <a href="/account/" className="text-inherit">
            <StaticText text={staticText.footerAccountData} />
          </a>
        </footer>
      </body>
    </html>
  )
}
