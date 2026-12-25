# Solara roadmap

_Last reviewed: 2026-11-01_

This is the plan for the remaining work, in priority order.
What is live today is in [status.md](status.md); the owner's steps are in the [owner checklist](OWNER_CHECKLIST.md); how lanes are run by parallel agents is in [CONTRIBUTING-AGENTS.md](CONTRIBUTING-AGENTS.md).
Finding IDs such as `BE-9` or `PROD-6` refer to the [archived October 2026 assessment](archive/assessment-2026-10/REPORT.md#finding-status).

## Owner steps first

The owner's steps unblock most of the engineering items below, so they come first.
The full, ordered list with exact console links, values, times, costs and checks is [Next steps, in order](OWNER_CHECKLIST.md#next-steps-in-order); in short:

- **A, anytime (free, no Blaze):** confirm a non-test Google account can sign in, then Google Calendar (API and OAuth client ID), branding, publishing and the two scope verifications, App Check, Sentry and a free uptime check, locking down the browser API key and Firebase Auth, Firestore quota caps and a traffic alert, trying the TTL policies, the `production` environment and keyless deploys, moving public values to variables, ruleset hardening, private vulnerability reporting, closing the open alerts, small clean-ups and, eventually, a lawyer's review ([LEGAL_REVIEW.md](LEGAL_REVIEW.md)).
- **B, staging:** the staging deploy is built ([item 34](#34-staging-deploy-before-the-pro-launch-built)); a staging project on Blaze with its own budget, keys and Stripe test mode, and the staging checks.
- **C, Pro launch:** Blaze, the budget kill switch, the Stripe webhook endpoint before the first Functions deploy, the first Functions deploy, monitoring and backups, the Open-Meteo key before billing, then billing, alerts and the release checks.
- **D, per feature switch:** Events from Google Calendar, events from Outlook, linked calendars and Pro alerts.

## Where we are (2026-11-01, through #166)

| Wave | State | PRs |
| --- | --- | --- |
| 0 - unblock and safety net | Done 2026-10-23 | #17-#21 |
| 1 - correctness, security, CI/CD | Done 2026-10-23 | #22-#30 |
| 2 - shared core, data layer, signed-in e2e | Done 2026-10-23 | #44, #47, #49-#52 |
| 4 - Tailwind 4, restyle and split, upgrades | Done 2026-10-24 (ESLint 10 and TypeScript 7 deferred, see Next up) | #57-#67 |
| 3 phase 1 - free launch (no Blaze) | Done 2026-10-24; Sentry and App Check wait for the owner's keys | #70, #71 |
| 3 phase 2 - Pro launch (Blaze) | Built and switched off (items 6, 9, 10, 11), hardened after the third, fourth and fifth reviews (items 14-18, 21, 22) and the sixth (items 25, 26); waits for the owner's Pro launch steps | #99, #102, #104, #106, #107, #118-#124, #126, #128-#130, #133, #134, #136, #138 |
| 5 - features | Done: scheduled activities, the reapply timer and UV alert, the daily briefing, family profiles, cloud-aware forecasts, skin typing, city pages, shade and surface, and .ics event import (events phase 1). Built and switched off: linked calendars with Pro event heads-ups (events phase 2, item 19), events already in Google Calendar (phase 2b, item 20) and events from Outlook (item 23). Built and switched off with linked calendars: the "Add a calendar from..." helper (item 24). Done: the dashboard hero, daylight-only slots and WHO wording (item 28), 320 px polish (item 31), rain and heat in activity windows (item 41) and sharing a calendar file or link to the installed app (item 42). Built and switched off with the alerts: the reapply reminder with Solara closed and the free daily UV push (item 40) | #55, #56, #103, #105, #108-#112, #114, #115, #117, #131, #132, #135, #137, #139-#144, #153-#155 |
| 6 - mobile app | Not started | - |

Also done: the move to `solara-uv.web.app` (#42, #45), Search Console verification (#43), the legal operator details (#46), the privacy policy's Google user data section (#48), the docs consolidation (#53), the costs page and Wave 3 decisions (#68), the new-user sign-in race and test flake fixes (#69), every CodeQL alert (#72, #73), the "fast checks locally, full suites on CI" agent contract (#74), the plan docs refresh (#75), and the fixes from the first post-launch code review (client findings in #79, server and rules findings in #81).
The Wave 4 lane details were removed now that the lanes are merged; what each lane changed is in PRs #57-#67.
The eighth review (REVIEW8, 2026-10-28: owner steps and Android readiness, security, delivery readiness; no critical findings) is fixed in three parallel lanes: FIX8A (privacy promises, the runbook's free-stage section, costs and site-only monitoring; done in #146, [item 32](#32-privacy-promises-free-stage-runbook-and-costs-from-the-eighth-review-fix8a-built)), FIX8B (account download and deletion in the browser on Spark; done in #147, [item 33](#33-account-download-and-deletion-without-functions-fix8b-built)) and FIX8C (the owner steps, the deploy env guards and docs, [item 35](#35-owner-steps-deploy-guards-and-docs-from-the-eighth-review-fix8c-built), #145), followed by request size and rules limits (item 36, #148), guest settings (item 37, #149), the staging deploy (item 34, #150), Android groundwork (item 38, #151) and the guest first-load headroom (item 39, #152).
The ninth review (REVIEW9, 2026-10-29) found the UI harness hitting its 20-minute limit and cancelling deploys; it runs in four parallel shards since #157 (about 7 minutes for the whole run), and its other findings are [item 44](#44-one-protection-window-clear-sky-advice-and-copy-from-the-ninth-review-qafix9-built).
The repository is public, with the "Protect main" ruleset (pull requests, squash merges only, 8 required checks), Dependabot alerts and security updates, secret scanning with push protection, and CodeQL.

## Next up

Each item lists its goal, scope, the files or areas it owns, acceptance criteria, what it depends on and a rough size (S: under a day of agent time, M: one to three days, L: more).
Items 1-8 need no Blaze and can start now; items 9-11 wait for the Pro launch; item 34 (built) unblocks the owner's staging steps.

### 1. Change-aware CI (done, #76)

Done 2026-10-25 in #76: each required check reports on every pull request and runs its suite only when the changed files can affect it; the README's [change-aware checks](../README.md#change-aware-checks) table lists which paths run which suite.
The CI audit of 2026-11-01 (#169) narrowed the map (deploy-only workflows and scripts, Functions tests and operations scripts), fixed one gap (`scripts/static-pages.mjs` now runs the harness), let `main` skip suites its pull request already passed on the same tree, and sped up the two longest suites; [docs/CI.md](CI.md) has the map, the times and the reasoning.

### 2. Sun arc peak label clipped on phones (done, #78)

Done 2026-10-25 in #78: the peak callout stays inside the arc's box at every width, for early and late peaks.

### 3. Faster app load on phones (done, #83, #93)

Done 2026-10-25 in #83 and #93: Lighthouse mobile LCP for `/app/` is about 2.1 s for a guest and the same for a returning account, whose dashboard now shows from this browser's copy while Firebase loads; a guest's first load is about 196 KB gzip of JavaScript, held under 200 KB by `tests/e2e/guest.spec.ts`.
On 2026-10-28 (#127) the install prompt and the dashboard's activity plan moved out of the first load: about 189 KB, and the budget became 193 KB.
Later that day [item 39](#39-guest-first-load-headroom-budget2-built) took it from 192.1 to about 182 KB, and the budget is now 186 KB.

### 4. App-shell service worker with an offline forecast (PERF-2, PROD-6 part) (done, #94)

Done 2026-10-25 in #94: an installed Solara opens offline from the app-shell service worker (`scripts/sw/shell.ts`, built after each build by `scripts/build-sw.mjs`) and shows the last forecast for the place with an offline notice and an "updated at" stamp.
A signed-in account opens read-only from this browser's copy until the browser is back online, and a deploy replaces the worker and its caches at once.

### 5. Place autocomplete in onboarding (PROD-6, done, #80)

Done 2026-10-25 in #80: setup and the header's location panel suggest places while typing, from Open-Meteo's place search (Nominatim's usage policy forbids client-side autocomplete; it stays for "use my location" names).
Settings' Location tab uses the same search (#95), and the data credits name GeoNames, the source of Open-Meteo's places.

### 6. Forecast proxy and licensing (BE-12, with D5) (built, #106)

Built 2026-10-27 in #106 and switched off: one provider adapter (`packages/core/src/forecast.ts`) behind the shared validated parser, and the `forecast` Function, which keeps the Open-Meteo commercial key on the server and caches per place (0.02 degree since item 14) and hour, with a 5 s timeout and a 6-hour last-good fallback ([DEPLOYMENT.md](DEPLOYMENT.md#forecast-proxy)).
The browser keeps calling Open-Meteo directly until the owner buys the plan (D5) and sets `FORECAST_PROXY_ENABLED` ([owner checklist step C9](OWNER_CHECKLIST.md#at-pro-launch-blaze)).

### 7. ESLint 10 (done)

Done 2026-10-27: ESLint 10.13.0 lints with the same 91 rules and no new disables.
`eslint-config-next` 16.4.3 allows ESLint 10, but three plugins it bundles still declare peer ranges that stop at ESLint 9: `eslint-plugin-react` 7.37.5, `eslint-plugin-import` 2.32.0 and `eslint-plugin-jsx-a11y` 6.10.2.
The root `package.json` therefore overrides their `eslint` peer to the installed version (`"$eslint"`), so `npm ci` and `npm ls` stay clean.
A probe file that breaks one rule of every bundled plugin gives the same findings under ESLint 9 and 10, and the resolved rule set is identical.
Remove the three overrides once those plugins declare ESLint 10 support.

### 8. TypeScript 7 (deferred)

- **Goal:** move to TypeScript 7 (Dependabot #40, #31).
  TypeScript 6.0.3, the last JavaScript-based release, is in use since 2026-10-27.
- **Blocked by:** TypeScript 7.0.2 ships the native compiler and no JavaScript compiler API: `require('typescript')` returns only the version, the rest is under `typescript/unstable/*`.
  `typescript-eslint` 8.72 (peer `typescript` below 6.1) and `next build`, which type checks through that API, both need it.
  TypeScript 7's `tsc` itself type checks both packages cleanly (checked 2026-10-27), but running it beside 6.0 would add a second compiler with the same semantics for no gain beyond speed, so it is not adopted.
- **Unblocks when:** `typescript-eslint` and Next.js support TypeScript 7.
- **Scope:** `package.json`, the lockfiles and any type fixes.
- **Acceptance:** typecheck, lint, tests and build pass in both packages.
- **Size:** S-M once unblocked.

### 9. Wave 3 phase 2: billing and account lifecycle (W3-A) (built, #102, #104)

Built 2026-10-27 and switched off behind `BILLING_ENABLED`; closes BE-9, BE-10 and BE-14 in code.

- #102: checkout for $2.99 a month or $19.99 a year with a once-per-account 7-day trial, the plans dialog's plan choice, the account page's billing summary and portal, tested end to end against a fake Stripe that delivers signed webhooks.
- #104: refunds for server-initiated cancellations, refunds and disputes ending Pro, a 7-day `past_due` grace period, deleting the Stripe customer, deletion that never stalls (missing resources count as done, a retry cap with an ERROR alert), TTLs on server-owned records and on Scheduled records, and a billing summary in the export.

Left for the owner: the Stripe test-mode run on the staging project, then the [Functions and Stripe](OWNER_CHECKLIST.md#functions-and-stripe) checks and switching billing on ([steps B4-C10](OWNER_CHECKLIST.md#at-pro-launch-blaze)).

### 10. Wave 3 phase 2: Pro-only morning alerts (W3-B) (built)

Built 2026-10-27 and switched off behind `ALERTS_ENABLED`; closes OPS-4, BE-19 and BE-11 in code.
The scheduled `alerts` Function (`functions/src/notifications/`) runs every 15 minutes for every time zone (D6), as the second of Cloud Scheduler's three free jobs, and sends each entitled Pro account (active, trialing or in the `past_due` grace period) one morning alert per local morning at its chosen hour, at most once per day, with per-run caps, a saved cursor, the owner's cost-guard pin, and removal of devices whose token FCM rejects.
Its own least-privilege identity is created by `infra/alerts-identity.sh` and named by `ALERTS_SERVICE_ACCOUNT`.
The emulator test (`functions/test/emulator/alerts.test.js`) simulates a day of runs across time zones: one alert per entitled account per local morning, none to Free, canceled, lapsed or deleting accounts.
The GitHub Actions notifier is retired.
Left for the owner: the real-device checks in the [owner checklist](OWNER_CHECKLIST.md#notifications), then switching alerts on (step C11).
The morning alert's text is built in `packages/core/src/alerts.ts` with the daily briefing's inputs, so it can switch to the briefing's text once that lands.

### 11. Wave 3 phase 2: operations (rest of W3-D, at Pro launch) (code built, #99, #107)

- **Built:** cost and abuse limits on every Function, the cost guard and the budget kill switch (#99); uptime checks and alert policies as code (`infra/monitoring.sh`, `infra/alerts/`), PITR, delete protection, daily backups and the image cleanup policy (`infra/backups.sh`), TTL policies (`infra/firestore-ttl.sh`), and [RUNBOOK.md](RUNBOOK.md) with alerts, rollback per component, restore steps and the secret rotation table (#107).
- **Left:** with the staging deploy built ([item 34](#34-staging-deploy-before-the-pro-launch-built)), the owner applies the scripts ([steps C2-C8](OWNER_CHECKLIST.md#at-pro-launch-blaze)), each alert is fired once in staging from a forced failure, and a restore drill is recorded in the runbook.
- **Closes:** OPS-15 (alerts and uptime) and OPS-17 in code; OPS-16 once the backups are on; OPS-12 with the staging project.

### 12. Wave 5: features

Each feature is its own lane that owns new files plus touch points agreed at kickoff.
Candidates, roughly ranked by impact over effort:

1. **Scheduled activities** - done (#55, #56); hidden in production until the Google OAuth client ID is set.
2. **Threshold UV alerts and a sunscreen reapply timer** - done: the reapply timer (#115) is free for every plan and runs in the browser; the UV alert (#112) is Pro, once a day when the forecast UV reaches the chosen level, outside quiet hours.
3. **Daily briefing card** - done (#108): "Today at a glance" on the dashboard (peak UV and time, the best lower-UV window for the plan, burn time at the peak, one line of advice), tomorrow's after dark, with a share.
   The words come from `dailyBriefing` in `packages/core/src/daily-briefing.ts`, and the Pro morning alert (item 10, `morningAlertMessage`) sends the same text, titled with its best window.
   An AI-written version stays a future option: it needs an LLM API key, which must stay secret behind a Function, so Blaze, and a cost line in [COSTS.md](COSTS.md).
4. **Family profiles as a headline Pro feature** - done (#105): "Plan for a group" uses the most sensitive person among those ticked for plans and burn estimates, the switcher works on phones, Free sees an honest Pro offer (a waitlist while checkout is off), and the plan comparison names the mode.
5. **Cloud-aware forecasts with confidence** - done (#110): the forecast now also requests Open-Meteo's `uv_index_clear_sky`, and the dashboard and week view say when clouds lower UV ("Clouds may cut UV to 4.1 from a clear-sky 6.3") and how sure a day is (high for three days, fair for days 4-6, low from day 7) (`packages/core/src/forecast-quality.ts`).
   Every UV value is written with one decimal by `formatUV` in `packages/core/src/uv-scale.ts`, in the app, the alerts, the calendar feed and the city pages (2026-10-28), so the hour chips, the briefing and the cloud note quote the same number; bands and thresholds read the whole-number index.
   Clouds are counted once in plans (#114, decided 2026-10-27): `uv_index` already includes the forecast clouds, so an activity plans on the clear-sky UV unless "Account for cloud cover" is on, when it plans on `uv_index` as it is (the old extra cloud discount is gone).
   The app, the calendar feed and the briefing share `planningUV` in `packages/core/src/planning-hours.ts`.
6. **Better skin typing** - done (#103): named Fitzpatrick types in setup, Settings and profiles, and an optional five-question quiz with the questionnaire's standard scoring.
7. **City landing pages** - done (#111): `/uv/<city>/` for 50 US and world cities and an index at `/uv/`, static HTML with no JavaScript, each with its typical UV by month, facts, a link that opens setup on the city, and its own title, description, canonical address and social cards; in the sitemap and linked from the landing page.
   The data is checked in (`lib/cities/`): daily UV and clear-sky UV for 2023-2025 from the CAMS global model via the Open-Meteo Air Quality API, averaged by month in local time by `scripts/city-climatology.mjs`, which is run by hand to add cities.
   Each city page carries structured data (JSON-LD: a WebPage about the city as a schema.org Place, and its breadcrumb trail) since 2026-10-28; `scripts/csp.mjs` hashes it into the page's policy at build time like every inline script.
   Later: a returning visitor's own plan wins over the city link (setup only).
8. **Shade and surface reflection factors** - done (#109): each activity can set its typical shade and the surface around it, which scale the UV it is planned against (cited, cautious factors in `packages/core/src/exposure.ts`), in the app and the calendar feed.
9. Linking with live events from Strava, Meetup and similar services, so Solara can plan around them (owner's idea) - scoped in [integrations/EVENTS.md](integrations/EVENTS.md); **phase 1 built**: .ics file import with the UV, burn time and sunscreen timing per event, for every signed-in account.
   **Phase 2 built and switched off** (item 19): linked calendars refreshed on the server and Pro heads-ups before high-UV events.
   **Phase 2b built and switched off** (item 20): events already in Google Calendar, read in the browser.
   **Built and switched off** (item 23): events from Outlook, read in the browser.
   **Built and switched off with linked calendars** (item 24): the "Add a calendar from..." helper.
   Next: Strava last (no future events in its API, a developer subscription and a 10-athlete cap); the Meetup, Eventbrite, Komoot and Garmin APIs are not needed.

### 13. Wave 6: mobile app (owner's learning project)

- **Approach:** Expo (React Native), chosen over a Capacitor wrapper so the app is truly native and the work teaches real mobile development.
- **Reuse:** all of `packages/core` (recommendation engine, forecast parsing, schemas); the UI is rebuilt natively.
- **Steps:** an Expo app in the repo using `packages/core`; Firebase sign-in on device with the same Firestore; native push for Pro alerts; TestFlight and a Google Play internal test track; a home-screen UV widget.
- **Crash reporting:** Sentry's React Native SDK in the same Sentry account as the web app; Firebase Crashlytics can be added later for deep native crash data.
- **Depends on:** an Apple Developer account ($99 per year) and a Google Play developer account ($25 once); native push needs item 10.
- **Android readiness:** the web-side groundwork is built ([item 38](#38-android-groundwork-in-the-web-repo-androidprep-built)); [integrations/ANDROID.md](integrations/ANDROID.md) has what the web app and backend need first: Pro stays bought on the web and the app is consumption only (default, owner may change, 2026-10-28), native OAuth clients, Play Integrity for App Check, Android push payloads, assetlinks.json, a Trusted Web Activity as the first Play listing, and the 12-testers-for-14-days rule.
- **Size:** L.

### 14. Cost and abuse fixes from the third review (FIX3A, built, #118-#121)

The third security review (2026-10-27) found that a request flood could still run up the Blaze bill and that an attacker could pause Pro for everyone; this item fixes its cost and abuse findings H1, H2, M1, M2, M3, M6, L1, L2 and L3 (the other findings are lane FIX3B's).
The owner's requirement: nobody can abuse the Blaze setup or run up costs, and it is not easy to break.

- **Cheap rejections and client addresses (H1, M2, M6):** a rejected request is turned away before any Firestore read or upstream call and logged once a minute instead of once per request; the HTTP instance caps are launch-sized (15 in all, down from 37); `infra/logging.sh` drops 99% of rejected-request logs; IPv6 clients are limited per /64; a runtime self-check and `infra/check-client-address.sh` catch a wrong `TRUSTED_PROXY_HOPS` ([DEPLOYMENT.md](DEPLOYMENT.md#cost-and-abuse-limits), [COSTS.md](COSTS.md#worst-case-under-a-flood)).
- **A real hard stop that cannot be turned against paying users (H1, H2, L1, L2):** a $25 budget with three tiers (warn at 50%, cost guard at 100%, detach billing at 300%, on by default); a budget-engaged guard ends by itself at the next budget period and the owner releases it with `infra/cost-guard.sh released --apply`; the scheduled Pro alerts are never paused by the budget; `budgetAlert` acts only on `BUDGET_ID` and runs as its own `solara-budget` identity, the only one allowed to detach billing ([RUNBOOK.md](RUNBOOK.md#budget-kill-switch)).
- **Paid forecast calls bounded (M1, M3, L1, L3):** a global upstream budget (1,500 an hour, 20,000 a day) shared by the proxy and the calendar feed, failing closed to the cached forecast; a 0.02 degree cache grid chosen from measured UV differences; the calendar feed reads the shared cache with 4 upstream calls per feed an hour; fallbacks are remembered and logged once a minute; setup's current UV and the place search go through the proxy (a new `placeSearch` Function on the commercial geocoding host) once it is on, and the feed never uses the free API once billing is on ([DEPLOYMENT.md](DEPLOYMENT.md#forecast-proxy)).

### 15. Trial, alert and export fixes from the third review (FIX3B, done, #122-#124)

The third review's findings M4, M5, L4 and L5, all in switched-off Pro features:

- **The free trial once per person (M4):** a keyed-hash trial history that survives account deletion keeps the trial from being taken again by a recreated account, the same verified email, or the same card on another account (#124, [DEPLOYMENT.md](DEPLOYMENT.md#trial-history)); the owner creates the `TRIAL_HISTORY_KEY` secret ([owner checklist](OWNER_CHECKLIST.md#at-pro-launch-blaze), step 14).
- **One planning skin type everywhere (M5) and validated server reads (L4):** the morning alert plans for a group's most sensitive person like the dashboard, and the alerts and the calendar feed read activities and profiles through the app's schemas (#122).
- **The alert history in the export (L5):** #123.

### 16. Fair forecast budget from the fourth review (FIX4A, done)

The fourth security review (2026-10-28, `handoff/review4.md`) found that the global upstream budget from item 14 was first come, first served: one caller with one App Check token could spend the hour's forecast calls, and place search shared the same pool (H1); an IPv6 /48 gave an attacker 65,536 per-address budgets, and the limiter evicted live windows under pressure (M1); and the feed's free-API forecasts could reach the proxy through the shared cache (L7).

- **Fair shares (H1):** each caller (an IPv4 address, or an IPv6 /64 with its /48 at 4 times as much) may cause 20 upstream calls an hour per budget, counted across instances; place search has its own budget (200 an hour, 2,000 a day); while a budget or share is spent, the last good forecast up to 12 hours old is served and flagged `stale` instead of a 503 ([DEPLOYMENT.md](DEPLOYMENT.md#forecast-proxy)).
- **Per-address limits per site (M1):** every IPv6 request also counts against its /48 at 4 times the limit, and the limiter never forgets a live window ([DEPLOYMENT.md](DEPLOYMENT.md#cost-and-abuse-limits)).
- **No free-API forecasts in the paid cache (L7):** the free API's forecasts stay in the feed instance's memory, and cached entries record their source.
- **The `stale` flag in the app:** the app parses `stale` and `fetchedAt` (`ServedForecastSchema` in `packages/core`), keeps the copy's real age in the forecast and the browser cache, never replaces a newer forecast with an earlier copy, and says on the dashboard when the forecast was updated (`components/ForecastNotice.tsx`, one note with the offline notice).
- **Not done, for later if real traffic needs it:** reserved shares for signed-in or returning users, serving the nearest cached cell, limited-use App Check tokens for cache misses, and a /32 tier.

### 17. Imported events hardening from the fourth review (FIX4B, built)

The fourth review's event findings M2, M3, the rules part of M4, L1, L2 and L3 ([integrations/EVENTS.md](integrations/EVENTS.md#phase-1-as-built)):

- **No file can freeze the app (M2):** one work allowance per file bounds the parser (a full 1 MB hostile file now parses in under half a second, against minutes to hours before), and the app parses in a Web Worker stopped after 20 seconds.
- **The soonest events always show (M3):** the list reads the 200 soonest-ending upcoming events, and "Remove all" removes every stored event.
- **Per-account caps (M4, rules part):** at most 1,000 imported events and 500 scheduled activities, enforced by `firestore.rules` through a key list per collection; imported events expire within 31 days of their end.
  The export paging is item 18's.
- **Re-imports, text and lookups (L1-L3):** a re-import removes events the calendar cancels and occurrences it no longer produces; bidi controls are removed from event text; place lookups stop at 10 per import.

### 18. Export, wording and UI fixes from the fourth review (FIX4C, built)

The fourth security review's findings M4 (the export part), L4, L5 and L6, and its UI leftovers (`handoff/review4.md`):

- **A bounded export (M4):** the account export reads every collection in pages of 200 documents inside one read-only transaction and stops at 5,000 documents per collection, naming any section cut short in `truncated` ([DEPLOYMENT.md](DEPLOYMENT.md#account-export-and-deletion)); an emulator test exports 1,250 events and 230 scheduled activities in pages and checks that deletion removes imported events.
  The per-account caps on what clients can write (1,000 events, 500 scheduled activities) are item 17's.
- **Account page wording (L4):** the export and deletion text name every section, imported events and the calendar feed included, from one list a test compares with the real export.
- **One way to write UV (L5):** every UV value has one decimal through `formatUV` in `packages/core/src/uv-scale.ts`, so the 1pm chip reads 10.3 like the briefing, in the app, the alerts, the calendar feed and the city pages.
- **Replaying Stripe webhooks after a detach (L6):** the [runbook](RUNBOOK.md#budget-kill-switch) has the steps to finish within 3 days of a billing detach, and the [owner checklist](OWNER_CHECKLIST.md#at-pro-launch-blaze) step 12 states what a detach at 300% stops; detaching stays on by default.
- **UI:** the briefing gives the clear-sky peak when clouds lower it ("UV peaks at 6.2 (High) around 1pm, or 10.8 if the sky clears", also in the morning alert) and the UV card no longer repeats that note; the briefing names the "lowest-UV window" while the hero names the next slot, so the two never contradict each other; at night "UV returns about 7am" is said once; after sunset the hour strip opens where UV returns even while the last hour is on it; the analytics consent banner sits at the top of the page flow and covers nothing at any width; the landing and city pages follow an OS theme change while open; city pages carry JSON-LD, hashed into their CSP at build time.

### 19. Linked calendars and Pro event heads-ups (Wave 5 item 9, phase 2, built and switched off)

Built 2026-10-28 by lane EVENTS2 and switched off behind `EVENTS_SUBSCRIPTIONS_ENABLED` (with `ENABLE_BLAZE_FUNCTIONS`; heads-ups also need `ALERTS_ENABLED`), as scoped in [integrations/EVENTS.md](integrations/EVENTS.md#phase-2-as-built).

- **Linked calendars:** a signed-in account links up to 5 https or webcal addresses in the Events section (loaded only when switched on); the `eventSubscriptions` Function fetches each and the `eventSubscriptionsRefresh` job (the third free Cloud Scheduler job) refreshes it every 6 hours, replacing its upcoming events and keeping the place and activity the person set.
- **Security:** https on port 443 only, public addresses only, checked after DNS resolution and on every redirect (at most 3) with the connection pinned to the checked address; 10 seconds, 1 MB after decompression, calendar content only; the address is a credential, kept in the server-only `eventSubscriptions/{id}` and never sent back to the app; the rules refuse client-created linked events and let the app change only their place and activity.
- **Cost:** per-account cap, per-account and per-address limits, the cost guard on the endpoint and the job, backoff and a pause after 7 days of failures; the Function keeps the per-account key list (1,000 events) itself; place lookups have their own budget and event forecasts come out of the forecasts' budget, each through the account's share ([COSTS.md](COSTS.md)); item 21 hardened it after the fifth review.
- **Heads-ups:** the `alerts` job sends Pro a push about 3 hours before an imported or linked event with UV 6 or higher, outside quiet hours, once per event; Settings has an "Event heads-up" switch.
- **Removal and accounts:** removing a link deletes its events and their keys; account deletion removes the account's links; the export lists linked calendars without their addresses and the heads-ups sent.
- **Tests:** unit tests for the URL rules, backoff, heads-up timing and wording, and the fetcher's SSRF, redirect, size, time and content checks; emulator tests for adding, refreshing, backoff and pause, the caps, removal, the rules, and a day of heads-ups; harness screens at 390 and 1440 px, light and dark.
- **Left for the owner:** the [Linked calendars](OWNER_CHECKLIST.md#linked-calendars) checks in staging, then `EVENTS_SUBSCRIPTIONS_ENABLED` ([group D](OWNER_CHECKLIST.md#per-feature-switch)).
- **Not done:** Strava (phase 3); reverse lookups of unnamed `GEO` points on the server; showing which linked calendar an event came from by name.

### 20. Events already in Google Calendar (Wave 5 item 9, phase 2b, built and switched off)

Built 2026-10-28 by lane GCAL, as scoped in [integrations/EVENTS.md](integrations/EVENTS.md#phase-2b-as-built); hidden until the build has the Google OAuth client ID (the switch that also shows Scheduled) and `GOOGLE_CALENDAR_EVENTS_ENABLED`.

- **What:** "Show my Google Calendar events" in the Events section reads the next 30 days of the chosen calendars (the main one by default, up to 10) in the browser with `calendar.events.readonly`, and keeps timed events with a place or a matching activity, with the same UV card, marked "From Google Calendar"; "Choose calendars" asks for `calendar.calendarlist.readonly`.
- **Privacy:** only title, time, zone, location text, place and activity are stored (`source: 'google'` in `users/{uid}/events`); no description, guests, links or tokens; video-call locations are dropped; the chosen calendars live in `users/{uid}/meta/googleCalendar` (the main one as `primary`), in the export as `googleCalendar` and deleted with the account; the privacy policy describes it.
- **Refresh and cap:** client only (no refresh tokens): every 30 minutes while the session holds a token, else on Refresh; at most 200 events a refresh within the 1,000-event key list; gone events removed, unchanged ones not rewritten; duplicates of file or linked events skipped.
- **Disconnect:** removes the events and the connection and revokes the grant with GIS (which ends Scheduled's access too, as the confirmation says; `oauth2.googleapis.com` added to `connect-src`).
- **Also (REVIEW5 L2 client part and UI items 4 and 5):** "Remove all" is now "Remove imported events" and keeps linked and Google Calendar events, which their next refresh would bring back; the empty "Link calendar" and "Save" buttons are outline buttons while disabled.
- **Tests:** unit tests for parsing, filtering, de-duplication, the refresh and the read calls; static and emulator rules tests for `google` events and the connection document; a signed-in browser test against the fake Calendar with the real rules; UI harness screens at 390 and 1440/1280 px, light and dark, with a fake Google.
- **Left for the owner:** the [Events from Google Calendar](OWNER_CHECKLIST.md#events-from-google-calendar) steps: after the Scheduled verification and REVIEW5 M3's outdoor-only heads-ups (FIX5B), add the two scopes, verify them with a demo video, then set `GOOGLE_CALENDAR_EVENTS_ENABLED`.

### 21. Linked calendar hardening from the fifth review (FIX5A, built)

The fifth security review's findings H1, M1, M2, M4, L3 and the server part of L2 (`handoff/review5.md`), all in linked calendars, which stay switched off:

- **A hostile link cannot crash or wedge anything (H1):** response bodies are read through one stream pipeline (`readBoundedBody`), so a corrupt gzip, a decompression bomb or a dropped connection fails only that fetch, never with an unhandled rejection; one deadline (`withDeadline`) bounds the whole fetch, decompression included; each attempt claims its link before fetching (`functions/src/events/lease.ts`), so a hanging or crashing link waits for its retry time instead of holding the queue, and counts as a failure at the next attempt; the run gives each link 90 seconds. The review's hostile sites are replayed over real TLS in `functions/test/safe-fetch.test.js`.
- **Own place lookup budget (M1):** 50 an hour and 300 a day, 10 an hour per account, separate from place search's; each text is looked up once per link.
- **Refreshes write only what changed (M2):** the link's events are read once inside the write transaction and unchanged ones are not written; the same answer as last time is parsed again only once a day; the key-list check runs at most once a day per link; [COSTS.md](COSTS.md) has the corrected numbers.
- **A refresh job that scales (M4):** every due link, oldest first, read a page at a time, 16 at a time, up to 3,000 a run, with an ERROR (an owner email) when a link waits 6 hours past its time.
- **Removal and deleted accounts (L2 server part, L3):** a link is marked `removing`, then its events and keys go, then the link and its summary entry, and the run finishes a removal that stopped halfway; nothing is written under a deleted account.
- **"Remove imported events" (L2):** the app's button (item 20) keeps linked events; if they are ever deleted anyway, the server notices the missing events and writes them back at the link's next refresh (emulator test).
- **Left:** refreshing only accounts active in the last 30 days, if the link count ever needs it.

### 22. Heads-ups, limiter, forecast shares and copy from the fifth review (FIX5B, built)

The fifth security review's findings M3, M5, L1, L4, L5, L6 and L7, and its UI items 2, 3 and 7 (`handoff/review5.md`):

- **Heads-ups only for outdoor events (M3):** an event gets a heads-up only when it counts as one of the person's (outdoor) activities (`countsAsOutdoorActivity` in `packages/core/src/event-heads-up.ts`, for files, linked calendars and Google Calendar alike); the same title starting within 30 minutes counts once across sources and keys; an account gets at most one every 3 hours, naming the soonest high-UV event and counting the others it covers; and a run reads every event whose heads-up can be due instead of the 5 soonest.
- **Publisher text in pushes (L4):** the push's title is Solara's own; the body quotes the event's name, cleaned of links, domains, e-mail addresses, phone numbers and invisible formatting, and cut to 40 characters.
- **A limiter that keeps serving newcomers (M5):** when its 10,000 exact windows are all live, new keys are counted in a fixed-size count-min sketch, which never under-counts, so throttled clients get no fresh budget and newcomers are still served.
- **Forecast shares by network, and a reserve (L1):** an IPv4 caller also counts against its /24 at 4 shares, and the browser's forecasts may spend only two thirds of the global budget, so a flood from many networks cannot stop the calendar feed or Pro heads-ups ([DEPLOYMENT.md](DEPLOYMENT.md#forecast-proxy)).
- **Copy and UI (L5, L6, UI items):** UV thresholds are named by band ("moderate or higher") wherever a decimal is shown, and the city table explains the WHO rounding once; briefing time ranges no longer break on phones; the consent bar is about 80 px tall on phones; alerts have their own Settings tab (Appearance is now Display, so six tabs fit a 320 px phone); the heads-up and quiet-hours hints say what heads-ups do; the Events section names every switched-on source.
- **Harness (L7):** the fixture's live reading follows the clock, so evening and night screens show that time's UV.
- **Not done, for later if real traffic needs it:** serving the nearest cached cell before a 503, and limited-use App Check tokens for cache misses.

### 23. Events already in Outlook (built and switched off)

Built 2026-10-28 by lane OUTLOOK, as designed in [integrations/OUTLOOK.md](integrations/OUTLOOK.md#as-built); hidden until the build has the Azure app's client ID (`MICROSOFT_CLIENT_ID`) and `OUTLOOK_CALENDAR_EVENTS_ENABLED`.

- **What:** "Show my Outlook events" in the Events section signs in to Microsoft in a popup and reads the next 30 days of up to 10 own calendars (the default one first) from Microsoft Graph in the browser, and keeps timed events with an address, a place picked in Outlook or a matching activity, with the same UV card, marked "From Outlook"; "Choose calendars" uses the same permission.
- **Sign-in:** a hand-rolled authorization code flow with PKCE (`lib/microsoft-auth.ts`, loaded only with the Outlook panel) for `Calendars.ReadBasic` only, against the `common` authority; no `offline_access`, so no refresh token, and the access token stays in memory; the static `/auth/microsoft/` page hands the code back over a BroadcastChannel without the framework, analytics or the service worker.
- **Privacy:** only title, time, zone, location text, place and activity are stored (`source: 'outlook'`); no body, attendees, organizer, meeting links, office rooms or homes; the chosen calendars live in `users/{uid}/meta/outlookCalendar` (the default one as `default`), checked by the rules like Google's (REVIEW6 L4), in the export as `outlookCalendar` and deleted with the account; the privacy policy has a Microsoft user data section.
- **Shared with Google Calendar events:** the refresh, duplicate, cap and place code now lives in `lib/calendar-events.ts`, so both connections follow the same rules (REVIEW6 M2, L4, L5); heads-ups follow `eventHeadsUpsEnabled()` with the new Outlook switch.
- **Tests:** unit tests for PKCE (RFC 7636's example), the popup flow and its errors, the redirect page, Graph mapping (UTC times, Windows zones, all-day, cancelled, declined, recurring, places, meeting and private locations), paging, throttling and the refresh; static and emulator rules tests; a signed-in browser test with the real popup and redirect page against a fake Microsoft sign-in and Graph and the real rules; UI harness screens at 390, 1280 and 1440 px, light and dark.
- **Left for the owner:** the [Events from Outlook](OWNER_CHECKLIST.md#events-from-outlook-only-for-the-outlook-connection) steps: the free Azure app registration, `MICROSOFT_CLIENT_ID`, a live check with a real account (it settles the design's open questions), one sign-in with production's headers, the cache cleared and the network throttled (item 29), then `OUTLOOK_CALENDAR_EVENTS_ENABLED`.

### 24. "Add a calendar from..." helper (built and switched off)

Built by lane LINKGUIDE as specified in [integrations/CALENDAR_LINKS.md](integrations/CALENDAR_LINKS.md#as-built), and switched off with linked calendars (`EVENTS_SUBSCRIPTIONS_ENABLED`).

- **Goal:** make linked calendars (item 19) easy to use: step-by-step instructions for getting a calendar link from Apple iCloud (public calendar), Google (secret address in iCal format), Outlook.com (published ICS link) and Yahoo (shareable ICS link), on a computer and on a phone where they differ.
- **Built:** "Add a calendar from..." under "Linked calendars" opens, on demand, a panel with the four providers, one short sentence per step (iCloud on a computer and on iPhone or iPad), each provider's reset or stop-sharing note, and the shared notes (the link is a key, changes take a few hours); `recogniseCalendarLink` in `@solara/core` names the provider of a pasted link and catches the common mistakes before anything is sent, and a card whose calendar sends no name shows the provider's name.
- **Tests:** unit tests for every recognition rule and hostile input, a copy test, harness screens for each provider at 390 and 1440 px (and 320 and 1280 px) in light and dark with 0 axe violations, and a signed-in test that adds a recognised Google link through the real Function.
- **Still open:** the steps marked unconfirmed in the document could not be checked in real accounts, so Yahoo ships with one sentence instead of numbered steps; the owner (or a later lane with test accounts) should confirm the open questions there.
- **Depends on:** item 19's linked calendars; it ships switched off with them (`EVENTS_SUBSCRIPTIONS_ENABLED`).

### 25. Heads-up fairness from the sixth review (FIX6A, built)

The sixth review's findings M1, L2 and the server side of L1 (`handoff/review6.md`):

- **Fair event forecast lookups (M1):** an account's heads-up looks up at most 10 event places per alerts run, its soonest events first; the walk over the accounts only gathers their events, and the run then hands its 200 lookups out one per account per round (the account whose next event starts soonest first, places already looked up free), so a few accounts with many events at new places cannot starve everyone else's heads-ups (`planHeadsUpLookups` in `functions/src/notifications/alerts.ts`; the review's probe is an emulator test).
- **No event silently dropped (L2):** a push also covers and counts ("1 more") every later high-UV outdoor event that could not get a heads-up of its own once the 3-hour gap ends, such as a 10K at 12:15 behind a 1K at noon, or a 7am start due only the evening before (`eventHeadsUpLaterPossible` in `packages/core/src/event-heads-up.ts`).
- **Heads-ups with either events switch (L1, server side):** the `alerts` job sends heads-ups when linked calendars (`EVENTS_SUBSCRIPTIONS_ENABLED`) or events from Google Calendar (`GOOGLE_CALENDAR_EVENTS_ENABLED`, now also written to the Functions params by the deploy) are on; the Settings switch and copy are lane FIX6B's; Outlook events (item 23) added their switch, `OUTLOOK_CALENDAR_EVENTS_ENABLED`, to `eventHeadsUpsEnabled` in `functions/src/notifications/config.ts`.
- **Not done:** remembering for an hour that an event's forecast was missing or low (review M1 suggestion 3); with 10 lookups per account, cached forecasts and the per-account upstream share, repeating them every 15 minutes costs a few cache reads.

### 26. Forecast budget sides, the sun's phase and docs from the sixth review (FIX6C, built)

The sixth review's findings L3, L6 and L7 item 1 (`handoff/review6.md`):

- **Neither side of the forecast budget can starve the other (L3):** the browser's forecasts and the server's own work (the calendar feed and event heads-ups) may each spend at most two thirds of the hourly and daily budget, counted on their own counters in the same lease transaction as the shared ones (`side` in `functions/src/forecast/upstream-budget.ts`).
  Before, the browser was held to two thirds but the server could spend all 1,500.
  Unit tests drive both directions through the deployed request pipeline, and an emulator test races instances of both sides.
  Linked calendars' place lookups were already a budget of their own.
- **The sun's phase from the sun (L7 item 1):** the live hero said "Before sunrise ... UV returns about 9am" at 8:05am in Los Angeles, an hour after sunrise, because the phase came from the UV (under 0.5 before the day's first hour of 0.5), not from the sun; evenings had the same flaw ("Sun is down" before sunset).
  Sunrise and sunset now come from NOAA's equations for the place's own date and zone (`packages/core/src/sun-times.ts`, moved from `lib/` in item 28), in the dashboard and in setup's UV preview.
  Harness screens (`tests/harness/sun-phase.spec.ts`) cover dawn, morning, evening and night in Los Angeles and Sydney.
- **Docs drift (L6):** the status table through #136, [COSTS.md](COSTS.md) (the two sides, the IPv4 /24 tier, linked calendars' place lookups in the worst case), [DEPLOYMENT.md](DEPLOYMENT.md#forecast-proxy) and the [runbook](RUNBOOK.md) (a side's exhausted budget, and why the place lookup ERROR can email a dozen times in a busy hour).

### 27. Google Calendar events and Settings from the sixth review (FIX6B, built)

The sixth review's findings M2, L4, L5, the app's copy for L1, and UI items 2-5 of L7 (`handoff/review6.md`), all in features that stay switched off:

- **Only towns of addresses are searched (M2):** a Google event's location goes to the place search only when it is written as an address (two or more parts with a state or province code, a postal code or a country, no person, room, office or meeting words), and then only its town (`googleLocationQueries` in `lib/google-events.ts`); dial-in numbers and passcodes are dropped like meeting links; other events are kept only when they match an activity, at the person's place, which they can set by hand.
  The privacy policy names what goes where for every event source: Open-Meteo's place search for files, linked calendars and Google Calendar, the forecasts at event places, the heads-up push through Firebase Cloud Messaging, and the proxy.
- **A disconnect wins (L4):** the rules accept Google events only while `users/{uid}/meta/googleCalendar` exists; a disconnect deletes it before the events; a refresh checks it (and its calendars) on the server before writing and records `syncedAt` with an update that never recreates it; a device that finds Google events without a connection removes them.
- **Every stored event counts (L5):** a refresh compares Google events with every stored event that has not ended, and the panel counts with an aggregate query (new `events` index on `source`, `end`) when the section holds only the soonest 200.
- **One heads-up rule (L1, app copy):** Settings' switch and the Events section's note use one sentence from the shared constants (outdoor events with an activity set, UV 6 or higher, from a file, a linked calendar or Google Calendar, at most one every 3 hours), shown when either outside source is on.
- **UI (L7 items 2-5):** the Free Alerts tab has the "See Pro plans" button; the Google panel's Disconnect is a quiet text button beside the calendar's name in a narrow card; the first Settings tab reads "Sun" on phones (still named "Sun profile"); the UI harness opens any Settings tab by URL.

### 28. Dashboard hero, daylight slots and UV wording (HERO, built)

What lane FIX6C found on the dashboard and left for later, through a day in Los Angeles in late October (sunrise 7:09am, sunset 6:04pm):

- **The hero at phone widths:** at 390 px the "Next lower-UV slot" time wrapped onto two lines ("8:05am–" / "8:50am") and its detail line was cut to "Running · Morning · Peak U...", because the "Start now" badge took the room.
  The badge now sits on the label's row, the time stays on one line, and the detail line wraps after a dot instead of cutting anything off, from 320 px; the desktop card keeps its shape.
- **"None" is not a UV category:** an index of 0 read "0.2 None now" in the UV card, the header chip, the hour strip's spoken labels and setup's preview, against the app's own scale legend ("Low (0–2)").
  `uvLabel` now names it "Low", the WHO's name for 0-2, everywhere it is used (the briefing and city pages included); the gray "none" shade of the band stays.
- **No slot in the dark:** before sunrise the hero offered a run at 6:40am and the briefing "Running 6:40am–11am", because UV 0 counted as the lowest of the day; evenings offered "3pm–8pm" past a 6:04pm sunset.
  Every window is now cut to the day's daylight, from the first 5-minute step after sunrise to the last before sunset (`daylightHours` in `packages/core/src/sun-times.ts`, moved from `lib/`, used by `findWindows`): the hero, the activity cards, "Best day this week", the week calendar, the briefing, the morning alert and the calendar feed alike.
  An activity whose preferred hours are all in the dark gets no slot, and the hero says so ("No daylight in your hours").
  "% of daylight hours fit" now counts only hours with the sun up.
- **One notion of "today is over":** at 5:20pm the briefing had turned to "Tomorrow at a glance" (no UV left) while the hero still offered a run this evening.
  Both now go by the place's sunset (`todayOver` in `packages/core/src/day-view.ts`): until sunset the briefing covers today and the hero stays, and both say no slot is left when the daylight is too short for the activity.
- **Tests:** unit tests for the daylight bounds, the briefing day, the plans, the alert and the feed; harness screens (`tests/harness/dashboard-hero.spec.ts`) at dawn, morning, evening and night at 320, 390 and 1280-1440 px, light and dark.

### 29. Outlook sign-in fixes from the seventh review (FIX7A, built)

The seventh review's findings M1, L1, L2, L3, L4 and L6 (`handoff/review7.md`), in features that stay switched off:

- **The sign-in no longer fails silently on a slow network (M1):** Solara's own `Cross-Origin-Opener-Policy` severs the app's handle on the popup the moment the redirect page arrives, so the popup reads as closed before the page has handed the code back; the hand-over script waited for two stylesheets, and when they took over 1.5 seconds the person signed in and nothing happened.
  The script is now the first thing in the redirect page's `<head>`, before any stylesheet or font (`data-head-first`, moved by `scripts/static-pages.mjs`, which fails the build if the page has none), and the app waits 5 seconds after `closed` before it treats the popup as closed by the person.
  The signed-in suite's test server now sends firebase.json's headers, and a new browser test (`tests/e2e/microsoft-sign-in.spec.ts`) runs the real sign-in code and redirect page on the Hosting emulator with 4-second stylesheets in Chromium, Firefox and WebKit; it failed in all three before the fix.
- **A sign-in cannot outlive a sign-out (L1):** forgetting the token also ends any sign-in still open, closing its popup, and a token redeemed after that is dropped.
- **Wording that is exactly true (L2, L3):** a refresh whose events are all already in Solara says so instead of "No events ... have an address"; the privacy policy says the Microsoft account is never stored (the browser reads calendar owners in memory), names "rooms and homes that Outlook marks as such", says Solara keeps no refresh token and holds the access for up to an hour (now capped at an hour in code); the panel says Solara "stored no" token; [OUTLOOK.md](integrations/OUTLOOK.md) has the real disconnect order and prompt behaviour.
- **Refresh reuses the Microsoft account (L3):** only "Show my Outlook events" shows Microsoft's account picker ("Outlook account picker" below).
- **Retry-After (L4):** a 429 without a usable `Retry-After` waits 5 seconds (at least 1, at most 30; seconds or an HTTP date).
- **The redirect page's own policy and Web Crypto (L6):** `/auth/microsoft/` has a Content-Security-Policy of its own with only its inline scripts' hashes, its own styles, font and icon, `connect-src 'none'` and no third-party origin; a page without `crypto.subtle` (a development server on a LAN address over http) says the sign-in needs a secure connection before any popup opens.
- **Left for the owner:** [step 10 of Events from Outlook](OWNER_CHECKLIST.md#events-from-outlook-only-for-the-outlook-connection), one sign-in with production's headers, the cache cleared and the network throttled, before `OUTLOOK_CALENDAR_EVENTS_ENABLED`.

### 30. Link helper, refresh note, UV card and sun times from the seventh review (FIX7B, built)

The seventh review's findings L5 and L7 (`handoff/review7.md`):

- **The helper blocks only what cannot be a calendar (L5):** a provider's web page, an HTML link or an embed link is still held back with its reason; any other link on a provider's host goes to the server with a warning ("This is not the usual Yahoo Calendar link. If linking fails, ..."), so Outlook's `/OWA/calendar/` in capitals and Yahoo hosts other than `calendar.yahoo.com` work again; hosts are compared exactly after lowercasing, and no part of a link is echoed or logged (`packages/core/src/calendar-providers.ts`).
  After "Link calendar" on a refused link the reason shows once, as the status, instead of also under the field.
- **The UV card at 320 px (L7.1):** the line under "Sun is down" ("UV returns about 9am tomorrow · 66°F · Clear") and under the reading wrap after a dot instead of cutting the weather off.
- **One refresh note (L7.2):** "Events update while Solara is open ..." shows once, below the Google Calendar and Outlook panels, instead of under each; both panels' own copies are gone.
- **The reading and the current hour's chip agree (L7.3):** at 5:20pm the reading said "0.1 Low now" beside a ringed 5pm chip reading 0.3, because the reading is the provider's live value at the clock's instant and the chip the forecast for the top of the hour (same rounding, different moments); the current hour's chip now shows the live reading as "Now", and pressing it keeps that reading.
- **The date line (L7.4):** `sunTimes` normalises the longitude to (-180, 180] first, so -180 gives the same sun as 180 instead of nothing.
- **Tests:** unit tests for every new recognition rule, the readout and the date line; `tests/harness/review7-helper-hero.spec.ts` at 320, 390 and 1280-1440 px, light and dark.

### 31. Dashboard polish at 320 px (POLISH, built)

Two UI findings left by the reviews, and what a pass over the whole dashboard at 320 px in both themes found:

- **The place name in the header (320 px):** the header cut the place to "San Luis ..." and even "Los Ange...".
  (Since [item 53](#53-em-dash-guard-and-a-one-line-header-place-name-polish2-built) the name keeps one line and ends in an ellipsis when it must.)
  The name now wraps to a second line inside the header row when it needs one (two lines at most, then an ellipsis), and under 360 px the header shows the Solara mark without its wordmark (still the home button's name), so "San Luis Obispo, California" reads in full beside the Sign in button or the profile switcher and account menu, with no sideways scroll.
- **Burn time and vitamin D with too little UV:** while the sun was up but UV was under 0.5 (5:20pm in Los Angeles in late October), both cards read "None" in the 23 px type of a number.
  They now say "No burn risk" and "UV too low" in 15 px words on the number's line, so a card with words stays the height of one with minutes, with "Until 9am tomorrow" below; a screen reader hears "21 minutes" instead of "21m".
- **Also at 320 px:** the day chips (Today, Tomorrow, More days) share one row with the refresh button instead of dropping "More days" to a row of its own, and "Best day this week" breaks after the dot instead of inside a time range ("6pm–" / "6:45pm").
- **Tests:** `tests/harness/dashboard-polish.spec.ts` at 320, 390 and 1280 px, light and dark, for a long, a medium and a short place name on the guest and Pro headers, the low-UV cards, a burn time beside "UV too low", the day chips and the best-day rows.

### 32. Privacy promises, free-stage runbook and costs from the eighth review (FIX8A, built)

The eighth review's findings SEC M1, M2, M3 and L7, QA H1, H2, M1 (runbook part), M2, M6 (the Outlook switch), L7 and L9, and PLAN L4 and L8 (`handoff/review8-sec.md`, `handoff/review8-qa.md` and `handoff/review8-plan.md`):

- **Retention the policy can keep (SEC M3, QA M2):** an account's events (every source) and scheduled activities that ended more than 30 days ago are deleted on each signed-in visit, from `components/App.tsx` through `lib/retention.ts`, whatever shows (before, events were pruned only when the Events section rendered, so never when the forecast failed, and scheduled activities only with Google Calendar set up).
  The policy's switch-dependent lines come from `lib/privacy-retention.ts`: without TTL they promise deletion on the next signed-in visit; with `PRODUCTION_DATA_STEPS.firestoreTtl` set after `infra/firestore-ttl.sh --apply`, they add that Firestore deletes them even if the person never comes back.
- **Other policy lines (SEC L7, PLAN L4):** reCAPTCHA follows the forecast proxy switch (guests too once it is on); the Pro waitlist email is named, with its purpose and how to leave it; backups are named only once `PRODUCTION_DATA_STEPS.backups` is set, and until then the policy says there are none.
- **Plan lists (QA L7):** "Calendar sync" shows only in a build with Google Calendar or the live feed; otherwise the landing page, plans dialog and Settings say "Calendar export", which is what Free has today (.ics export and "Add to Calendar").
- **Runbook (QA H2, M1, M6):** a "Free stage (Spark)" section: where to look, Hosting and rules rollback, and an emailed export or deletion request step by step, with `infra/account-request.mjs` (export reads `users/{uid}` and every subcollection plus the per-account top-level records; delete lists first and needs `--apply`); the heads-up rollback row and the "Heads-up switch" decision name `OUTLOOK_CALENDAR_EVENTS_ENABLED`.
- **Monitoring on Spark (QA H2.2):** `infra/monitoring.sh --site-only` creates only the uptime check on `https://solara-uv.web.app/app/` and its email alert; `--functions-only` adds the rest at the Pro launch.
  `npm run lint:sh` runs shellcheck on `infra/*.sh` and `.github/scripts/*.sh`, and CI runs it with the lint (QA L9).
- **Costs (QA H1, SEC M1, M2, PLAN L8):** COSTS.md says that on Spark the quotas are where the site stops; "Worst case under a flood" covers a Hosting download loop and a Firestore write loop with their mitigations; a Stripe fees row and a corrected break-even (about 12 monthly subscribers for the $29 forecast plan, not 10).
- **Tests:** `lib/privacy-policy.test.ts` checks every switch-dependent line in both states and that the page renders them; `lib/retention.test.ts`; `tests/e2e/signed-in/events-limits.e2e.ts` deletes ended events on a visit whose forecast fails (it failed before the fix).

### 33. Account download and deletion without Functions (FIX8B, built)

The eighth review's SEC M4, QA M1 and PLAN M4 (`handoff/review8-sec.md`, `handoff/review8-qa.md`, `handoff/review8-plan.md`): on the free Spark plan the Functions are not deployed, so the account page disabled "Download account data" and "Delete permanently" and said "Account controls will become available after the Cloud Functions and App Check are configured."
Signed-in people could not export or delete their data, and Google Play will require a working web deletion link.

- **Download in the browser:** without Functions the page reads every document of `users/{uid}` the rules let the owner read (the account, imported events, scheduled activities, the Google and Outlook connections, the linked calendars' summary, notification devices) and downloads the same file as `exportAccountData`; both build it with `@solara/core/account-export`, checked against the Function's response contract.
- **Delete in the browser:** after "Type DELETE" and a fresh Google sign-in (`reauthenticateWithPopup`), `lib/account-self-service.ts` deletes the imported events and scheduled activities with their keys taken off the key lists in the same batches, then in one batch the emptied key lists, the Google and Outlook connections and the account document, reads everything back (running again if another tab saved meanwhile), and only then deletes the Auth user (`deleteUser`) and clears the browser (account data, guest plan, notification registration and delivery cache, every `solara_` entry but the theme and install choice).
  A failure says what happened in plain words: nothing deleted, some data deleted (retry picks up where it stopped), or data deleted but the sign-in left.
- **Rules (with emulator tests for every delete):** the owner may delete the account document while it holds no billing (no paid plan, no `stripeCustomerId`), and a key list once it names no key, which keeps the caps intact.
  Server-only records stay server-only: an account with notification devices, a calendar feed or linked calendars (none of which the Spark plan writes), or with billing, is told before anything is deleted to email contact@n8builds.dev.
- **The Functions stay the path when deployed** (`ENABLE_BLAZE_FUNCTIONS`), since they also reach server-only data and end billing.
- **Words:** the developer notice is gone; the page offers "Something not working? Email contact@n8builds.dev ..." as the way out, and the privacy policy's "Your rights" says the page downloads and deletes right away, with email as the fallback within 30 days.
- **Tests:** unit tests for the export builder, the browser deletion (blocked, retried, partial failure, sign-in failure) and the browser clean-up; `functions/test/emulator/firestore.rules.test.js` ("self-service account deletion"); `tests/e2e/signed-in/account-self-service.e2e.ts` creates settings, imported events and a scheduled activity in the app, downloads and checks the file, deletes the account and finds nothing left in Firestore or Auth; `tests/harness/account-controls.spec.ts` at 320, 390 and 1280 px, light and dark, with no axe violation.
  The code loads only on the account page, on demand.

### 34. Staging deploy before the Pro launch (built)

Built for REVIEW8 PLAN H1, so the owner's staging steps ([B1-B6](OWNER_CHECKLIST.md#staging-before-the-pro-launch)) can run on a second Firebase project ([DEPLOYMENT.md, Staging](DEPLOYMENT.md#staging)).

- **Hosting:** `firebase.json` names its configs by target (`app`, `redirect`) and `.firebaserc` maps them per project (production's two sites unchanged; `app` to `solara-staging`); `check-hosting-target.js` resolves them with the locked firebase-tools, and a full Hosting deploy to staging fails by design.
- **Functions:** `APP_URL` moved to `functions/.env.uv-activity-planner` and `functions/.env.solara-staging`, with no code default, and `check-functions-params.js` refuses production's origin for any other project (CI resolves both projects' params); production's resolved params are unchanged.
- **Workflow:** `deploy-staging.yml`, by hand, deploys the commit it runs from (the live site only from `main`), reads only `STAGING_*` settings from the `staging` environment, skips with a notice until `STAGING_FIREBASE_PROJECT_ID` is set, builds and smoke-tests the export, and deploys indexes, rules, Functions (when switched on) and the app target to staging, or only a branch's site to a 7-day preview channel (D9 previews; production previews are not safe, see DEPLOYMENT.md).
- **Guards:** `staging-target.mjs` and the staging mode of `check-public-env.mjs` (`NEXT_PUBLIC_DEPLOY_ENVIRONMENT=staging`) refuse production's project, sites, hosts, Functions host, keys and service accounts, also inside the built export (which found share links falling back to production's address; they now use the build's own site); staging builds are `noindex`; guard tests keep the two workflows apart.
- **Left for the owner:** B1-B6, starting with the `staging` environment and its variables (B1a); promoting a tested staging commit to production stays a merge to `main`.

### 35. Owner steps, deploy guards and docs from the eighth review (FIX8C, built)

- **Owner steps:** [Next steps, in order](OWNER_CHECKLIST.md#next-steps-in-order) is one verified list in four groups (anytime, staging, Pro launch, per feature switch), each step with what it unlocks, the console page, what to copy where, time, cost and how to check it; it adds the security steps the review found missing (website restriction on the browser key, `localhost` out of Auth, only Google as a provider, Firestore quota caps and a traffic alert, ruleset hardening, private reporting, closing the open alerts, trying TTL now) and a first check that a non-test Google account can sign in; the Open-Meteo key now comes before billing and the Stripe webhook endpoint before the first Functions deploy (REVIEW8 PLAN H1, M1, M2, L1-L3, L5, L6, L9; SEC L6, L8, M2, M3; QA M5, L8).
- **Deploy guards (PLAN M3, SEC L9):** `.github/scripts/check-public-env.mjs` fails the build when Functions are on without the App Check site key, when alerts are on without the VAPID key, and when an App Check debug token is set, including one in the `.env` files the build reads.
- **Docs:** `docs/HANDOFF.md` points at status.md and the handoff process instead of keeping its own state; SECURITY.md is current; `.env.local.example` lists every switch; [integrations/ANDROID.md](integrations/ANDROID.md) holds the Android readiness assessment.

### 36. Request size, webhook logs, Pro-only linked calendars and rules limits from the eighth review (FIX8E, built)

The eighth review's SEC L1-L5 and the code side of M2 (`handoff/review8-sec.md`):

- **Request bodies (SEC L1):** the Functions Framework read and parsed every body Cloud Run passed (up to 32 MiB) before a function ran; one 30 MB JSON body took a 256 MiB instance from about 135 MB to over 400 MB.
  The deploy entry point now guards the framework's server (`functions/src/shared/body-limit.ts`): a declared length over the function's limit (8 KiB, 256 KiB for the Stripe webhook) is answered 413 without reading the body, and a body without a length is held back until it is complete and within the limit, or answered 413 the moment it passes it; the connection is closed and the function never runs.
  `@google-cloud/functions-framework` is now a pinned dependency, so the tested framework is the deployed one.
- **Stripe webhook (SEC L2):** forged requests are logged once a minute per kind (`ThrottledLog`), the per-address limit is 60 a minute instead of 300, and the Stripe client is built only for a verified event.
- **Linked calendars are Pro-only (SEC L3):** adding and refreshing need Pro in the Functions (`hasProEntitlement`), the scheduled refresh pauses the links of an account that is no longer Pro without fetching them (`pro-required`), and removing works on any plan; a Free account sees a Pro offer instead of the form, a lapsed one its links with Remove only, and the plan comparison lists the feature for Pro (decision "Linked calendars plan").
- **Rules (SEC L4):** a key list holds only record keys mapped to `true` (32 hex characters for events, Google event ids for scheduled activities, with the joined length held so a key cannot hide commas), and `groupProfileIds` at most 768 characters in all.
- **Rules tests (SEC L5):** every server-only collection (the 14 top-level ones, tombstones' billing clean-up records, and `billingResources`, `alertState` and any unknown collection under an account) refuses get, list, filtered list, create, update and delete from its own account and from a signed-out client, and every collection group query is refused, also filtered to the caller.
- **Per-account write rate (SEC M2):** considered and left out; [COSTS.md](COSTS.md#writing-to-firestore-in-a-loop-any-signed-in-account) says why (a rules timestamp gate covers only some write paths, still allows more than Spark's daily quota, and would break real imports), so the Firestore quota caps, the operations alert and App Check remain the defence.
- **Tests:** `functions/test/body-limit.test.js` runs the real Functions Framework on the deploy entry point; `functions/test/hardening.test.js` floods the webhook with 570 forged requests; `functions/test/emulator/event-subscriptions.test.js` ("Pro only"); `functions/test/emulator/firestore.rules.test.js` (key lists, group selection, server-only collections and collection groups); `tests/harness/events.spec.ts` (the Free offer and a lapsed account at 390 and 1440 px, light and dark, no axe violation); `tests/e2e/signed-in/linked-calendars.e2e.ts`.

### 37. Guest settings and polish from the eighth review (FIX8D, built)

The eighth review's QA M3, L1-L5 and L11 (`handoff/review8-qa.md`), and a tighter account page:

- **Guests can change skin type, theme and units after setup (M3):** the burn card says "Now · fair skin, no SPF · Edit", and "Edit" opens Settings on the Sun profile; a guest's header has a Settings button (the account menu's place), which reaches Display (theme, units) and every other tab.
  Changes are kept in the guest plan on this device.
  Settings now lives in `components/SettingsHost.tsx`, opened through a context (`lib/open-settings.ts`) from anywhere in the app; it replaced App's never-set `prefsOpen`/`prefsTab` state and the header's `forceOpenTab` path (L2).
  The Settings sheet still loads on demand.
- **Escape closes the header's location panel (L1)** and returns focus to the place button, as the account menu and profile switcher do; with place suggestions open, the first Escape closes only them; the button has `aria-expanded`.
- **Setup's skin step quotes the UV it just showed (L3):** "Times are rough minutes to a burn without sunscreen at UV 7.0, the UV right now", with each type's minutes at that UV (fair skin ~21 min, as the dashboard then says); under UV 3 or without a reading it uses UV 10 and says so.
- **Copy that reads true (L4):** the briefing says "Seek shade while UV is very high or extreme, from 11am to 5pm" (the band before the hours, also in alerts); the hero is "Next slot for Hiking" instead of "Next lower-UV slot", which a slot planned with SPF can contradict, and an activity card's "Next slot: tomorrow at 6am".
- **Failures name the forecast service (L5):** "The forecast service isn't answering right now. Solara will try again in a minute."; the forecast store retries every minute while a screen shows the place (`errorRetryMs` in `lib/forecast-store.ts`), and "Retry" shows loading until it answers; with no forecast at all the dashboard and calendar show an empty state ("No forecast yet", "Try again now", loaded on demand) instead of a blank page; setup's place search says "Place search isn't answering right now."
  On phones the guest header's Settings and Sign in tighten a little, so "San Luis Obispo, California" still reads in full on two lines.
- **One Pro offer in the Events section:** a Free account saw two stacked "See Pro" offers (linked calendars, item 36, and the event heads-up note); with alerts on, the heads-up note makes one offer for both ("Pro adds linked calendars and a heads-up ..."), and Linked calendars keeps its Pro badge and what it does.
- **"CC BY 4.0" stays on one line (L11)** in setup's credits, city pages and the terms.
- **Account page:** each action leads with one sentence ("Get a copy of your Solara data as a JSON file.", "Permanently deletes your account, its data and your Solara sign-in. This cannot be undone."), with the full lists behind "What's included" and "What's deleted, and what stays"; every fact of the old text is kept (`lib/account-data.ts`).
- **Deferred, L6 (a cold `/app/` visit on slow 3G shows "Loading..." for about 14 s):** prerendering setup's first step is not small or clean.
  `/app/` cannot know before its JavaScript runs whether the browser holds a guest plan or a session, so a static setup step would flash before every returning visitor's dashboard unless an inline script hid it; the step would also be dead until hydration (typing or "Use my location" would do nothing for those 14 s, or be lost), and setup itself is loaded on demand to keep it out of a returning guest's first load.
  A better route is a smaller first load for a first visit (setup without the dashboard's code), measured with the review's slow 3G probe (`handoff/review8-probes/QA/` on the owner's machine).
- **First load:** a guest's first load is about 192.7 KB gzip (191.9 KB before), under the 193 KB budget.
- **Tests:** `tests/e2e/guest-settings.spec.ts` (each finding on the real export, all failing before the fix), `lib/forecast-store.test.ts` (retries every minute, a manual retry), `lib/onboarding.test.ts`, `lib/account-data.test.ts`, the briefing and alert tests; harness screens `guest-settings-skin`, `guest-settings-display` and `account-controls-details` at 320, 390 and 1280 px, light and dark, with no axe violation.

### 38. Android groundwork in the web repo (ANDROIDPREP, built)

The eighth review's Android readiness list (REVIEW8 PLAN part 3, "Small changes worth making in the web repo now"), items 2-8, so the owner's Expo app ([item 13](#13-wave-6-mobile-app-owners-learning-project)) and a first Trusted Web Activity start from shared code; the web app behaves as before.
The details are in [integrations/ANDROID.md](integrations/ANDROID.md).

- **Planning logic in `packages/core`:** plan limits, per-day activity windows, the next slot, the scheduler, the planner, today's state (`todayOver`), the skin quiz, the reapply timer, the UV strip and the key-list maths moved from `lib/` with their tests, each its own entry point (`@solara/core/<module>`) that the web app imports directly; `lib/` keeps the browser-only code.
  One source of truth: the record caps live in `record-caps.ts`, the linked-calendar Function uses core's `fitToCap` instead of its own copy, and a test holds `PREFS_LIMITS` to `TIER_LIMITS`.
  `packages/core/src/portable.test.ts` keeps core free of browser and Node globals.
- **Hermes:** imported event keys use core's own SHA-256 (identical digests, proven against Node and Web Crypto), and core reads time zones without `formatToParts` where an engine lacks it, tested on an Intl limited to what Hermes documents.
- **Entitlement:** a server-owned `subscriptionProvider` (`stripe`, read as `stripe` when absent) that `hasProEntitlement`, the account page and the export read; an unknown provider grants nothing.
- **Push:** Android devices get `android.notification` on the `solara-alerts` channel with high priority and the same collapse key; the web stays data-only.
- **Store build:** `NEXT_PUBLIC_STORE_BUILD=1`, or a session opened by an Android app (`android-app://` referrer or `?source=twa`), hides every price, upsell and checkout; a guest may still sign in free.
- **Client version:** Function calls send `X-Solara-Client: web/<commit>`, which the Functions validate and log, ready to refuse a too-old native build later.
- **Manifest:** an `id` and two `shortcuts`; the export and Hosting upload of `/.well-known/` files are checked, ready for assetlinks.json.
- **First load:** `@solara/core` is marked free of import side effects (as BUDGET2 also does), so unused barrel modules leave the first load; a guest's first load measured 192.1 KB gzip, against 192.7 KB on `main` before, with the store check included.
- **Tests:** the moved unit tests, `sha256.test.ts`, `hermes-intl.test.ts`, `key-lists.test.ts`, `client-version.test.ts`, `lib/store-build.test.ts`, `tests/manifest.test.ts`, `tests/well-known.test.ts`, the Functions' entitlement, CORS and logging tests, the rules and alerts emulator tests, and `tests/harness/store-build.spec.ts`.
- **Still to do for Android:** the Google Calendar and Microsoft Graph REST calls and the offline cache shapes in core, `screenshots` in the manifest, assetlinks.json (it needs the package name), and the same-site auth domain; `share_target` is done ([item 42](#42-share-a-calendar-file-or-link-to-solara-sharetarget-built)).

### 39. Guest first-load headroom (BUDGET2, built)

#149 left a guest's first load at 192.7 KB gzip of JavaScript (192.1 KB after item 38), against the 193 KB budget in `tests/e2e/guest.spec.ts`, so the next dashboard feature would not have fitted.
It is now about 182 KB (182.0 KB for the hermetic e2e build, 182.5 KB with a Firebase config like production), and the budget is 186 KB.

- **Measured first:** source maps of the first-load chunks, with the marginal gzip size of each module (what leaving it out saves).
  React, Next.js and Turbopack's runtime are about 131 KB of it and fixed; the app's own code was about 53 KB, and the React Compiler's output was 7 KB of that.
  Webpack instead of Turbopack was larger (194.9 KB).
- **The React Compiler is off (8.1 KB):** compiled components are about 30% larger.
  At 4x CPU throttling, 12 taps on the UV strip took about 110 ms of script with it and 122 ms without (about 1 ms a tap), and start-up script time and event latency were the same, so it cost more than it saved on a phone ("React Compiler" in the decisions below).
  The code already memoizes by hand where it matters, and the react-hooks lint rules still enforce the Rules of React, so it can come back with one line.
- **`@solara/core` is free of import side effects (0.9 KB):** first measured here, and already on main with item 38 (`"sideEffects": false`), so the bundle drops the core modules nothing in the browser uses.
- **The slot planning loads with the activity plan (1.2 KB):** core's `next-slot`, `planner` and `scheduler` find activities' slots, and a new guest has none; the dashboard gets them from the activity plan's chunk, which it already waits for before a plan with activities paints (`useActivityPlanning` in `components/deferred.tsx`); `nowHourOf` moved to core's `zoned-time`.
- **The analytics code loads only when it has something to do (0.7 KB):** `lib/analytics-runtime.ts` (GA4's start-up and the cookie clean-up) loads at once for someone who allowed analytics, and otherwise only while gtag.js runs or its cookies are left over; the consent banner itself is unchanged and still laid out from the first frame; the privacy page's control has its own module.
- **Also fixed:** with browser source maps on (the deploy's Sentry upload), the step after the build removed every map, because Turbopack names a chunk's map only in its `sourceMappingURL` comment; such maps are now kept (`lib/orphan-source-maps.mts`).
  At desktop widths the guest header's controls moved as they grew during start-up (a layout shift of 0.0006 at 1280 px); they now take the rest of the row (`components/Header.module.css`), so nothing moves.
- **Tried and left out:** the sign-in button's click code on demand saved 0.2 KB; the scheduled-activities helpers, Stripe's return handling and the upsell card are each under 0.5 KB.
  Further savings, if ever needed: lucide-react's runtime and icons (about 1.4 KB); the Valibot schemas (about 4 KB) read the guest plan safely and stay.
- **Unchanged for returning visits:** the service worker, the cached account and the cached forecast work as before, and the activity plan still shows with the dashboard.
- **Lighthouse mobile (12.8.2, simulated slow 4G and 4x CPU, HTTP/2 with Brotli, median of 9 runs interleaved before and after):** a first visit (setup) went from score 95, LCP 2.11 s, TBT 243 ms to 96, 1.97 s and 193 ms; a returning guest's dashboard from 90, 1.45 s, 399 ms to 93, 1.36 s and 309 ms; CLS is 0 in every run, before and after.
- **Screens:** `/app/` at 320, 390 and 1280 px, light and dark, for a guest without and with an activity, is pixel-identical before and after, with CLS 0 at every width; a frame every 50 ms during load shows the same sequence (the loading screen, then the whole dashboard, the activity plan included).
- **Tests:** the budget test at 186 KB; the activity plan's hero slot is found in the dashboard's first frame; a guest's dashboard opens without layout shifts at 320, 390 and 1280 px; without consent nothing from analytics loads and leftover `_ga` cookies are removed; `lib/orphan-source-maps.test.ts` covers maps named apart from their chunks; the signed-out e2e suites and the UI harness (0 axe violations) pass.

### 40. Reapply reminders with Solara closed and a free daily UV push (REMIND, built and switched off)

The eighth review's two "must-have before a public launch" notification features (REVIEW8 PLAN part 2), built and switched off behind `ALERTS_ENABLED` like the rest of the alerts, since both need Functions (Blaze); free for every signed-in account.
The details are in [Free pushes](DEPLOYMENT.md#free-pushes-the-daily-uv-push-and-reapply-reminders).

- **Reproduced first:** the timer lived only in the tab, so with every tab closed nothing on the server knew a reminder was due; the signed-in e2e test checks that no record exists before Start and that one does after.
- **Reapply reminder by push:** Start, "I reapplied" and "Swimming or sweating" write one "remind me at" record (`users/{uid}/reminders/reapply`) that `firestore.rules` validate (a random id, the mode, the application time against the server's clock, the reminder exactly 2 hours or 80 minutes later, a one-day TTL) and only the owner may read, write or delete; Stop deletes it.
  The record is a Firestore write, so a timer started offline is scheduled once the phone is back online.
  The `reapplyReminderScheduled` trigger counts it (40 a UTC day per account) and enqueues a Cloud Tasks task for its time; `reapplyReminderTask` sends it once (12 a day per account) and deletes the record; each `alerts` run sweeps reminders more than 2 minutes overdue as a backstop, and both paths claim the record in a transaction, so only one sends.
  The push and the tab's own notification share one tag and one delivery marker, so a device never shows it twice; Android devices get the visible high-priority notification from item 38.
  The card says the reminder also comes to the account's devices with Solara closed, or how to turn alerts on.
- **Cloud Tasks over the 15-minute job alone:** the job would be up to 15 minutes late, about a fifth of an 80-minute swimming interval; a task is on time and the job stays the backstop (default, owner may change; [COSTS.md](COSTS.md): about 2 Cloud Tasks operations a reminder, free up to about 16,000 a day).
- **Free daily UV push:** "Protect from 10:10am to 3:40pm today", with the peak, at the morning hour (or when quiet hours end), only while protection is needed and only on days the UV index reaches 3 (`packages/core/src/daily-uv.ts`); Pro keeps the personalised morning plan instead.
  Registering a device enrols the account (`alertSchedule/dailyUv`), and the `alerts` job, after Pro's alerts, reads only the enrolments that are due, at most twice a day each: about 10 reads per enrolled account a day instead of 96 ([COSTS.md](COSTS.md)); forecasts come from the server's side of the budget with a per-account share, at most 300 new places a run.
  A Free account may register devices once alerts are on; Settings' Alerts tab shows it the daily UV on or off, its hour and quiet hours, with Pro's alerts offered below.
- **Plans:** `TIER_LIMITS` has `dailyUvPush` and `reapplyPush` (Free and Pro); the plan comparison lists "Daily UV push on high-UV days" and "Sunscreen reminders with Solara closed" for Free only once alerts are on.
- **Data:** the download includes the waiting reminder (`reapplyReminder`) and the daily UV pushes in the alert history; the privacy policy says what the reminder stores and for how long; browser deletion removes the record.
- **Tests:** core (`daily-uv.test.ts`, `reapply.test.ts`, `push.test.ts`, `tiers.test.ts`), Functions (`reminders.test.js`, registration and runtime options), rules (`reapply reminder record`), emulator (`test/emulator/reminders.test.js`: delivery once by task or sweep, caps, Stop, a day of daily UV runs across time zones), signed-in e2e (`reapply-reminder.e2e.ts`) and harness states at 320, 390 and 1280 px (`reapply-reminders.spec.ts`).
- **Owner, at switch-on (step C11):** enable the Cloud Tasks API, give the deploy identity `roles/cloudtasks.queueAdmin`, and run `infra/firestore-ttl.sh` again for the `reminders` TTL ([owner checklist](OWNER_CHECKLIST.md#at-pro-launch-blaze)).

### 41. Rain and heat in activity windows (RAINHEAT, built)

REVIEW8 PLAN part 2's first "strong next" feature: outdoor plans fail on rain and heat, not only UV.

- **Forecast:** `precipitation_probability` and `apparent_temperature` join the one app forecast request (`appForecastRequest`), so the proxy, the calendar feed and the alerts read them with no extra call.
  Both are optional everywhere (the validated parser, the proxy's cache and the browser's forecast cache), so a forecast cached before them still loads and plans on UV alone until it refreshes.
  The precipitation amount is not requested: the chance of rain decides, and the request stays at 10 variables, one Open-Meteo call ([COSTS.md](COSTS.md#forecast-providers)).
- **Planning (`packages/core/src/weather-fit.ts`):** an hour is skipped for an activity when rain is likely (50% or more) and it avoids rain, or when it feels hotter than its limit.
  Defaults by preset: swimming and surfing go ahead in rain, water sports have no heat limit, strenuous activities (running, cycling, hiking, court sports, golf, dog walks) stop at a feels-like 32°C (90°F) and everything else at 38°C (100°F).
  Every planner builds its hours through `planningHours` (the app's windows and next slot, the planner, the calendar view, the briefing, the morning alert and the calendar feed), so they skip the same hours.
- **Settings:** each activity's "Rain and heat" section has "Avoid rain" or "Go ahead" and a "Max feels-like" in the display unit (or "No limit"), stored as `avoidRain` and `maxFeelsLikeC` (Celsius) only when they differ from the defaults; `firestore.rules` allowlists both keys, with the rules and emulator tests updated.
- **Words:** `ActivityDayPlan.weather` lists only the hours the UV alone would have offered that the weather takes away, so rain and heat are named only where they change the advice: the hero when the slot moved or is gone, the card above its windows, the briefing's line after the window ("Rain likely 6pm–7pm"), the morning alert's body, and an event heads-up's line when the event feels too hot ("It may feel like 97°F: bring water and take breaks").
  The free daily UV push (item 40) stays as it is on purpose: it plans no activity, so there is no slot for the weather to move, its forecast UV already counts a rainy day's clouds, so "protect from ... to ..." holds in the rain, and a general heat warning without an activity's limit would be a new kind of alert, not a change to this one.
  The UV readout shows "80% rain" in place of the sky's label for an hour with likely rain; the hour strip itself is unchanged, to keep it clean at 320 px.
- **Tests:** `weather-fit.test.ts`, the rain and heat cases in `next-slot.test.ts`, `briefing.test.ts`, `alerts.test.ts`, `events.test.ts` and `event-heads-up.test.ts`, the parsers and caches (`core.test.ts`, `lib/forecast.test.ts`, `lib/cache.test.ts`, `lib/prefs.test.ts`), the feed (`functions/test/feed-sun.test.js`), the rules, and `tests/harness/rain-heat.spec.ts` (fixtures in `rain-heat-fixtures.ts`) at 320, 390 and 1280 px.
- **First load:** the rain and heat logic in core and the briefing and readout lines add about 1.4 KB gzip to a guest's first load (183.8 KB on the base with items 40 and 42, budget 186 KB); the settings, card and hero notes load with the activity plan and the dialogs.
- **Also fixed:** the Edit activity dialog's grid overflowed at 320 px (its 300 px column minimum), and a briefing line could break inside a time range.

### 42. Share a calendar file or link to Solara (SHARETARGET, built)

The deferred Web Share Target from events phase 1 (`handoff/events.md`, REVIEW8 PLAN part 2 "Strong next features", [integrations/ANDROID.md](integrations/ANDROID.md) item 8): on Android, the installed app (and a Trusted Web Activity later) is in the share sheet, so an invite from Gmail, an .ics file from Meetup or a ticket app, or a calendar link goes straight into Solara's existing import.
The details are in [integrations/EVENTS.md](integrations/EVENTS.md#sharing-to-solara-as-built).

- **Reproduced first:** a multipart POST to the app, as the share sheet sends it, against the export served by the Hosting emulator with the worker running, showed "Page not found"; `tests/e2e/share-target.spec.ts` now passes on the same setup.
- **Manifest and worker:** `share_target` posts files (`calendar`) and links (`title`, `text`, `url`) to `/app/share-target/`; the app-shell worker takes that POST (`lib/share-target.ts`), reads at most 1 MB plus 32 KB of it, keeps one calendar file of at most 1 MB or one https or webcal link as plain bytes in its own cache for 30 minutes, and redirects to `/app/?shared=<id>`.
  Other file types, larger files and empty shares keep only the reason; a POST from another website keeps nothing; the shell's version cleanup leaves the share's cache alone, and an expired share is removed whenever the app opens.
- **Existing installs:** a worker from before this sends the POST to Hosting, which now serves a static `/app/share-target/` page asking to share again; the offline shell is unchanged, and a share made offline is kept and shown once back online.
- **The app:** `?shared=<id>` loads "Shared with Solara" at the top of the dashboard, in a chunk nothing preloads: the file is read in the parser's Web Worker with every limit of a picked file and previewed (its first three events and how many more), and "Import N events" runs the same import as "Import .ics" after the person confirms; a guest is asked to sign in, and the file waits through the sign-in.
  A calendar link fills the linked calendars field and opens "Add a calendar from..." at its provider on Pro (Pro-only since item 36), offers Pro on Free, and a web page link explains how to get the .ics file.
- **Security:** only the expected types and sizes are kept, nothing shared is run, rendered or sent before the person imports it, the stash is cleared after use or 30 minutes, and the Content-Security-Policy is unchanged.
- **First load:** a guest's first load measured 182.4 KB gzip on the hermetic e2e build (182.0 KB before), within the 186 KB budget; the card and its code load only with `?shared=`.
  Parts loaded on demand (`components/deferred.tsx`) now try again once the browser is back online, so a part first needed offline appears when the network returns.
- **Privacy:** the policy's "Storage on your device" says a shared file or link stays in the browser for up to 30 minutes and is sent nowhere unless imported.
- **Tests:** `lib/share-target.test.ts`, `lib/shared-item.test.ts`, `tests/e2e/share-target.spec.ts` (with the service worker, on the Hosting emulator), `tests/e2e/signed-in/share-target.e2e.ts` (the import on the emulators, a guest signing in from the card, links on Pro and Free) and `tests/harness/shared-item.spec.ts` (each state at 320, 390, 1280 and 1440 px, light and dark, 0 axe violations).
- **Not done:** sharing several files at once keeps the first calendar file; iOS has no Web Share Target.

### 43. Security fixes from the ninth review (SECFIX9, built)

The fixes for `handoff/review9-sec9.md` (REVIEW9 SEC9, everything merged in #145-#155); each was reproduced first with the review's probes (`handoff/review9-probes/SEC9/`) or a new test.

- **H1, I4 compressed bodies:** every HTTP Function answers `415 unsupported-encoding` to a `Content-Encoding` other than `identity` before the Functions Framework reads the body (the probe's 334-byte brotli body had taken the Stripe webhook's process to 1.9 GB; now 136 MB, unchanged); Stripe sends plain JSON, which it signs. Event-driven Functions are no longer wrapped: they are private, and a Firestore event can exceed 8 KiB.
- **M1, I3 reminder writes:** each write of the reminder record stamps `reminders/writes` with the server's time and must come 10 seconds after the last (150 rapid rewrites: 1 accepted); the app spaces quick changes itself; a record is never rewritten under the same id; the trigger settles a capped day with one read.
- **L1-L3 browser deletion:** the rules refuse the account document's delete while a feed, linked calendars or notification devices exist (registration now writes `private/notificationDevices`), without a sign-in from the last 10 minutes, and without the `accountSelfDeletions/{uid}` marker in the same batch, which keeps another tab from writing the account back for an hour; the `maintenance` job removes markers a day old.
- **L4 emailed requests:** `infra/account-request.mjs` exports the Account data page's own file and deletes only with `--confirmed-reply <date>`; the runbook asks for a reply from the account's address.
- **L5 daily UV forecasts:** at most a third of the server's side of the forecast budget, spread over the runs (46 new places a run with the defaults).
- **L6 share target:** a POST whose `Origin` names another site is refused; Chromium gives the worker `Origin` but not `Sec-Fetch-Site`, and a site that hides its address arrives like the share sheet, so the confirmation stays.
- **L7 staging:** production's Google OAuth, Microsoft and Sentry clients are refused; SECURITY.md, OWNER_CHECKLIST B1a and WIF_SETUP.md say the staging identity is the real wall and the environment comes first.
- **L8 store mode:** `?source=twa` counts only in an app window (display mode standalone, fullscreen or minimal-ui), so a link in a browser tab cannot hide a web subscriber's "Manage subscription"; the `android-app://` referrer still counts anywhere.
- **I1:** the client build line is logged once a minute per Function.
- **I5, I6 not changed:** typing `avoidRain` and `maxFeelsLikeC` breaks the rules' expression budget even for one call per activity (re-measured, documented in `firestore.rules`); `dailyUv` is typed, and a refused write may be reported as the expression limit.
- **Tests:** `functions/test/body-limit.test.js`, `functions/test/emulator/firestore.rules.test.js`, `functions/test/emulator/reminders.test.js`, `functions/test/emulator/self-deletion.test.js`, `functions/test/account-request.test.js`, `functions/test/forecast-fairness.test.js`, `functions/test/http.test.js`, `lib/reapply-reminder.test.ts`, `lib/account-self-service.test.ts`, `lib/share-target.test.ts`, `lib/store-build.test.ts`, `.github/scripts/staging-target.test.mjs`, `tests/e2e/share-target.spec.ts`, `tests/e2e/android-groundwork.spec.ts`, `tests/harness/store-build.spec.ts`, `tests/e2e/signed-in/reapply-reminder.e2e.ts`.
- **Owner:** confirm on staging that a compressed POST is refused and a reminder arrives on time; answer emailed deletions only after a reply; check store mode on a device for every way the app opens (launcher, shortcut, notification, share) before the Play listing; give the staging identity no production role.

### 44. One protection window, clear-sky advice and copy from the ninth review (QAFIX9, built)

REVIEW9 QA9's findings H1, M1-M4 and L1-L8 (`handoff/review9-qa9.md`).

- **H1, harness timeout (#157):** the UI harness runs as four Playwright shards with a 15-minute limit each; the required "Signed-in UI harness" check waits for them and merges their screenshots and axe reports, so no ruleset change was needed. The whole quality run takes about 7 minutes instead of 20.
- **M1, one protection window:** `packages/core/src/protection.ts` works out when the UV index reaches a band, between the hours on 5-minute steps; the briefing's tip and low-UV hours, the Pro morning and UV alerts and the free daily UV push all quote it, so they give the same times ("from 9:05am to 4:40pm", where the briefing said "10am to 5pm"). The calendar feed and event heads-ups state no protection times, so they had nothing to share.
- **M2, cloudy days:** protection advice is judged on the clear-sky UV, as activity plans are ("Cloudy days" in the decisions below): the briefing no longer says "little sun protection" on a day whose clouds may break, the free push still goes out, and the cloudy forecast stays as context ("UV peaks at 2.0 (Low) around 1pm, or 6.8 if the sky clears").
- **M3, M4, docs:** the Cloud Tasks and Eventarc steps are in B5, B6 and WIF_SETUP's roles, group D's row is "Alerts and free pushes", the alerts checks point at the **Alerts** tab, and status.md, this page and the handoff are current.
- **L1-L8, copy and UI:** the Alerts tab promises nothing that is switched off; the plan row reads "Daily UV push on days you need protection"; durations read "45 min", "2 h 47 min" everywhere (`packages/core/src/duration.ts`); time ranges use one en dash style (`lib/time.ts` `timeRange`) and "from 9am to 11am" after "from"; apostrophes are straight; a store build names no plan to buy in Settings; the account page lists only what the build can hold; the landing page and the Pro dialog pitch only what Pro adds; after sunset the strip's callout reads "Today's peak".
- **Tests:** `packages/core/src/protection.test.ts` (the surfaces agree on five fixture days; the cloudy-day cases), the briefing, alert and push tests, `functions/test/emulator/reminders.test.js` (an overcast day still gets the push), `lib/account-data.test.ts`, `packages/core/src/duration.test.ts`, and harness assertions in `settings-states`, `store-build`, `design-bugs`, `daily-briefing` and `dashboard-polish` at 320, 390 and 1280 px, light and dark.

### 45. Sunscreen amount and SPF guidance (SPFGUIDE, built)

REVIEW8 PLAN part 2's "Sunscreen amount and SPF guidance" (UVLens's most praised feature): the reapply timer and the activities coach how much sunscreen, which SPF and when to reapply.
The rules and their sources are in [SUNSCREEN.md](SUNSCREEN.md).

- **Core (`packages/core/src/sunscreen.ts`):** about a teaspoon (5 mL) per part of the body (face with neck and ears, each arm, each leg, front, back), 7 teaspoons (35 mL, a shot glass) for the whole body; the parts an activity usually bares follow its preset (swimwear for swimming, surfing and paddleboarding; face and arms for baseball, coffee, lunch and reading; face, arms and legs, as the vitamin D estimate assumes, for the rest and custom activities).
  SPF advice by the day's clear-sky peak UV and skin type: none needed under UV 3, SPF 30+ broad spectrum from 3, SPF 50+ from 8 or for Fitzpatrick types I and II; put it on 20 min before going out, reapply every 2 h and after swimming, sweating or towelling off.
- **UI:** the sunscreen timer's "How much sunscreen?" disclosure (today's SPF for the plan's skin type, the teaspoon rule, the whole-body amount and when to reapply); each activity card's "Sunscreen" row ("about 5 tsp for face, arms, legs") when it is planned for UV 3 or more; and the SPF rule for the chosen skin type in Settings, Sun profile.
  The timer's durations now read "every 2 h" and "every 1 h 20 min while swimming or sweating", like the rest of the app.
  The timer's placeholder grew with its idle card, so the dashboard still opens without a layout shift (`tests/e2e/guest.spec.ts`), and the due card's tint uses the darker accent for the disclosure so it keeps its contrast.
- **Data and privacy:** nothing new is stored, for guests or accounts, so the rules and the privacy policy are unchanged.
- **First load:** the guidance loads with the timer, the activity plan and Settings, which were already loaded on demand, so a guest's first load is unchanged.
- **Tests:** `packages/core/src/sunscreen.test.ts`, the guide in `tests/e2e/reapply.spec.ts`, and `tests/harness/sunscreen-guidance.spec.ts` (the timer idle and running, an activity card and Settings at 320, 390 and 1280 px, light and dark, nothing cut off, 0 axe violations).

### 46. Languages (setup and the app in Spanish, built)

The owner chose to build a language setup now (2026-11-01).
Built in two parts: the language setup and the whole app in Spanish (I18N, #162), then server-written text and the static pages in Spanish (I18N2, #163), with the device language for notifications (#164).

- **Built:** every word of the app (`/app/`, the account page, shared plans, the static fallback pages) is in typed message catalogues, English as the source and Latin American Spanish with "tú" (`messages/`, `packages/core/src/messages/`, [how it works and how to add a language](i18n/README.md)).
  A missing message, an extra one or one with other parameters fails the typecheck; `messages/i18n.test.ts` checks that each translation prints every value its English message prints, and the lint rule `solara/no-literal-ui-text` fails on new text written into components.
- **Built:** the language comes from Settings, Display (kept in the browser for a guest, synced as the account's `language`, checked by `firestore.rules`), else the device (`navigator.languages`), else English; `<html lang>` and the page titles follow it, and dates, numbers and the clock follow it too ("mié, 17 jun", "1 p.m.", "2 h 47 min").
- **Built:** English stays in the code and needs no download; Spanish downloads only its own translations, the opening screen's (about 5 KB gzip) before the app shows, so nothing changes language on screen, and every other namespace with the part that shows it ([item 50](#50-quality-fixes-from-the-tenth-review-qafix10-built); it was one 19 KB chunk right after the opening screen's).
  The language setup costs English about 4 KB of the guest's first load (catalogue keys and the small runtime), so the budget moved from 186 to 192 KB (decision "First-load budget").
- **Built:** the safety wording (burn times, SPF, shade, UV categories, sunscreen amounts) is marked in each Spanish catalogue and listed for a native speaker in [es-review.md](i18n/es-review.md); UV categories use the WHO and PAHO terms (Bajo, Moderado, Alto, Muy alto, Extremo).
- **Tests:** `messages/i18n.test.ts`, `packages/core/src/i18n.test.ts`, `lib/i18n.test.ts`, `tests/no-literal-ui-text.test.ts`, `tests/e2e/languages.spec.ts` (a Spanish device, switching in Settings, the Spanish first load) and `tests/harness/spanish.spec.ts` (the main screens in Spanish at 320, 390 and 1280 px, light and dark: no sideways scroll, nothing cut off, no English left, 0 axe violations).
- **Built (second part):** server-written text in the account's language: the Pro morning and UV alerts, the free daily UV push, the reapply reminder push, event heads-ups and the calendar feed's events and calendar name follow `users/{uid}.language` when a language is chosen, else (on Automatic) `users/{uid}.deviceLanguage`, else English (decision "Server language").
  Their words are a typed core catalogue (`packages/core/src/messages/server.ts`), and the Functions build each text inside `inAccountLanguage` (`packages/core/src/server-language.ts`), which switches every shared core namespace for that synchronous piece of work only.
- **Built (second part):** the static pages in Spanish (decision "Language pages"): `/es/`, `/es/privacy/`, `/es/terms/`, `/es/uv/` and `/es/uv/<city>/`, static like their English pages (the landing and city pages ship no framework JavaScript), with `<html lang="es">` (set at export by `scripts/static-pages.mjs`, since the one root layout writes English), a canonical address, `hreflang` alternates both ways with English as x-default, sitemap entries with their alternates, and a visible link to the other language on every page (`lib/page-language.ts`).
  The city pages name cities, regions, countries and months in Spanish (`lib/cities/names.ts`, `messages/city-pages.ts`), and the landing page shows the app in Spanish (`public/landing/dashboard-es-*.webp`).
  The privacy policy and terms are translated in full, say the English version prevails, and translate a dated English version (`TRANSLATED_FROM` in `lib/legal.ts`): a change to the English text fails `lib/privacy-policy.test.ts` until the translation catches up.
  The footer and the consent banner link the legal pages in the page's language.
- **Built (second part):** the icon picker's search understands Spanish words in Spanish (`messages/icon-search.ts`), ignoring case and accents, and still finds the English ones; the sunscreen timer's placeholder is its idle card, invisible, so it is as tall as the card in every language (the Spanish card was 31 px taller at 320 px and pushed the page down when it appeared).
- **Tests (second part):** `packages/core/src/server-language.test.ts`, Spanish pushes and feed in `functions/test/functions.test.js` and the emulator suites (`alerts.test.js`, `reminders.test.js`), `lib/city-pages.test.ts`, `lib/page-language.test.ts`, `lib/static-pages.test.ts`, the Spanish legal pages in `lib/privacy-policy.test.ts`, `lib/emoji-catalog.test.ts`, `tests/e2e/spanish-pages.spec.ts` (every pair linked both ways, `lang`, canonical, `hreflang`, the sitemap), `tests/harness/spanish-pages.spec.ts` (every Spanish page at 320, 390 and 1280 px, light and dark: no sideways scroll, nothing cut off, no English left, 0 axe violations) and `tests/harness/sunscreen-timer-space.spec.ts` (the timer's place and the card are the same height in English and Spanish at 320, 390, 768 and 1280 px).
- **Built (device language, owner decision 2026-11-01):** a signed-in account on Automatic stores the language the app resolves from the device as `deviceLanguage` (`en` or `es`, never the device's own list), apart from the choice in Settings, written only when it changes, so the last device to open the app wins (`deviceLanguageToSave` in `lib/device-language.ts`, loaded only for a signed-in account, called from `lib/use-account.ts`); the Functions write its pushes, alerts, reminders, heads-ups and calendar feed in it (`accountLocale` in `packages/core/src/server-language.ts`).
  `firestore.rules` accepts it only on an update (owner only, `en` or `es`), which keeps a full new account within the expression budget; it is in the account download and goes with the account on deletion like every preference.
  The privacy policy (English and Spanish, November 1, 2026) says the account keeps a language for its notifications, and the Settings hint says Automatic uses the last device's language.
  Tests: `packages/core/src/server-language.test.ts`, `lib/device-language.test.ts`, `lib/firestore-rules.test.ts`, the feed in `functions/test/functions.test.js`, `alerts.test.js`, `reminders.test.js` and `firestore.rules.test.js` on the emulator, and `tests/e2e/signed-in/device-language.e2e.ts` (an Automatic account opened on an English then a Spanish device stores `en` then `es`, and the real reminder delivery writes its push in English then Spanish).
- **Owner:** the Spanish legal pages join the native-review sheet ([es-review.md](i18n/es-review.md)) and need counsel's review too.
- **Not in the app:** the Google Play listing text and screenshots are translated separately in the Play Console.

Languages, in order:

| # | Language | When | Why |
| --- | --- | --- | --- |
| 1 | English (US) | Now | Default; also serves Australia, the UK and Canada, since units and date formats follow the device |
| 2 | Spanish (Latin American) | Now, with the setup | About 13% of US households, plus Mexico and Latin America, where UV is high all year |
| 3 | Portuguese (Brazil) | When usage shows demand | High UV, a large Android market and an outdoor culture |
| 4 | French | When usage shows demand | Large market with summer sun and travel; same layout direction as English |
| 5 | German | When usage shows demand | Large market with summer sun and travel; same layout direction as English |
| Later | Arabic, Hebrew | Only if clearly needed | Right-to-left languages need the whole layout mirrored, a separate project |

When to add the next language: when its speakers reach roughly 5 to 10% of users, measured from Google Analytics browser languages and, once the Android app exists, Play Console installs by country.

### 47. Security fixes from the tenth review (SECFIX10, built)

The fixes for `handoff/review10-sec10.md` (REVIEW10 SEC10, main at `a77907a`); each was reproduced first with the review's probes (`handoff/review10-probes/sec10/`) or a new test.

- **M1 reminder spacing without an account document:** the rules accept a reminder write only when `users/{uid}` exists, so a sign-in that never saves its settings can no longer delete the write stamp and write again at once (the probe's 50 writes in under a second; now 0 of 5 accepted).
  `reminderWritten` also returns before any other work when the account document is missing, and [COSTS.md](COSTS.md) says the trigger runs on every reminder write from the first Functions deploy, not only once alerts are on.
  The app writes reminders only for an account it has loaded or created (`lib/session.ts`), which the signed-in reminder suite checks end to end.
- **L1 the "just deleted" marker:** it now carries `expireAt`, exactly a day after the token's `auth_time` (the rules check it, so no device clock is trusted, and its write needs the recent sign-in), with a TTL policy in `infra/firestore-ttl.sh` and an index exemption; the `maintenance` job still removes markers a day old.
  TTL deletes may need billing, so until the policy or the job runs the marker stays; both privacy policies (English and Spanish, November 1, 2026) now say so in one line, which is in the native-review sheet ([es-review.md](i18n/es-review.md)).
- **I3 bookkeeping in the download:** both data downloads carry a `bookkeeping` section: when the sunscreen reminder was last written, the day's reminder counts (the Function's file only) and when a notification device was last registered.
- **I4 window margin:** an ID token lives an hour, so the window in which nothing of a just-deleted account may be written is now 75 minutes instead of exactly an hour, in case Firestore accepts a token with some clock leeway past its expiry; the only cost is that a sign-in whose Auth user could not be deleted waits 15 minutes longer.
- **Tests:** `functions/test/emulator/firestore.rules.test.js` (M1, L1, I4), `functions/test/emulator/reminders.test.js`, `functions/test/emulator/lifecycle.test.js`, `packages/core/src/account-export.test.ts`, `lib/account-self-service.test.ts`.
- **Owner:** run `infra/firestore-ttl.sh` again (print, read, then `--apply`) for the new `accountSelfDeletions` policy, with step A12 or C8; L2 (the browser key, `localhost`, the `production` environment and the unused secret) stays with the owner steps.

### 48. Vitamin D log (VITD, built on the device)

The owner's next feature (2026-11-01), after the Review 10 fixes: a vitamin D log, the sun exposure log with a vitamin D tally planned before item 46, renamed.
[PLAN.md](PLAN.md) Phase 2: this spec is step C8, the device-only build C9; account sync (C10) stays unbuilt for now (decision "Vitamin D log sync").

**Status:** built on the device only (C8 spec and C9, 2026-11-01), on by default; account sync (C10) is not built for now (decision "Vitamin D log sync", [LEGAL_REVIEW.md](LEGAL_REVIEW.md) L6).

**Goal:** someone who spent time in the sun writes down the session and sees roughly how much vitamin D it may have made and how close it came to a burn, with every number labelled as an estimate with its source.
It is a diary, not a coach.

**Never:** no goals, targets, streaks, badges, rewards or reminders to go out; no "you can stay N more minutes"; nothing that makes more sun look better.
A session past the burn time is never shown as more vitamin D: skin stops making more after about one burn dose, so the log says the extra time added none.

**One calculation for the card and the log** (`packages/core/src/vitamin-d.ts` and `vitamin-d-session.ts`, shared with the future Android app):

- The dashboard's vitamin D card and the log read the same constants and functions, so they never disagree: the card's minutes are the time a log session of those minutes on arms and legs, without sunscreen, counts as `VITD_DOSE_IU` (about 1,000 IU).
- A session's dose is its share of a burn dose (minimal erythema dose): the sum over its minutes of UV / (`SKIN_BURN_BASE[skin]` x 10), the same burn model as `burnMins`.
- Vitamin D: about 1,000 IU for 0.3 of a burn dose with arms and legs bare (Holick, Am J Clin Nutr 2004, the card's rule of thumb), in proportion to the dose and to the uncovered skin.
- Uncovered skin, four presets relative to the card's arms and legs: face and hands 0.25, face and arms 0.5, arms and legs (T-shirt and shorts) 1, swimwear 2; from the share of the body each leaves bare (about 10%, 25%, 45% and 85%, Lund and Browder chart), rounded and labelled rough.
- Sunscreen yes or no: the session's UV is divided by 2.5 for both the burn and the vitamin D, the factor the plans already use for SPF 30+ (`effectiveMaxUV`); as people apply it (a quarter to half the tested thickness) sunscreen blocks far less than its label says (Neale and others, Br J Dermatol 2019;181:907).
  The log never suggests leaving it off.
- No UV cut-off beyond the card's: any UV of 1 or more counts, in proportion, so a low sun counts slowly ("takes longer when the sun is low"); minutes under UV 1 count toward the burn but not the vitamin D, the card's "UV too low" (the UV 3 floor was found wrong, `handoff/review10-verify10.md` I3).
- Vitamin D stops adding up at one burn dose: about 3,300 IU for arms and legs, 6,700 in swimwear (previtamin D reaches its equilibrium within about one burn dose; Holick, MacLaughlin and Doppelt, Science 1981).
- Age is not modelled; the help text says older skin makes much less (MacLaughlin and Holick, J Clin Invest 1985) and needs vary widely.
- Numbers are rounded to the nearest 50 IU ("under 50 IU" below that) and always read "about" and "estimate".

**Inputs per session:** date (today or up to a year back, never later), start time, length (1 minute to 10 hours), uncovered skin (the four presets), sunscreen yes or no.
The UV comes from the forecast for the forecast's today, averaged minute by minute over the session's hours; for an earlier day, which the forecast does not cover, the person enters the UV (0 to 15, one decimal).
The skin type is the plan's own (Settings, Sun profile; the active profile's, not a group's most sensitive), kept with each entry so a later change does not rewrite old sessions.

**What it shows:**

- Each session: its time and length, its estimated vitamin D, and its burn risk: minutes against the burn time at its UV ("40 of 38 min burn time"), as "Well under your burn time" (under half), "Close to your burn time" (half to all) or "Past your burn time: skin likely to redden" (at or over it).
- Today's and the last 7 days' estimated totals, compared in words with a commonly cited daily amount: 600 IU (15 mcg) a day for adults up to 70, 800 IU over 70 (US National Academies 2011, the NIH Office of Dietary Supplements' fact sheet), said to be an intake figure for food and supplements, not a target for the sun.
- A simple 7-day bar chart of the daily estimates, with day labels and values on screen and a table for screen readers; no goal line.
- Add, edit and delete; "Log it" on a finished activity (an activity card's "Done for today") logs the slot the plan recommended for it today with one tap (its length, the clothing its preset implies, its sunscreen setting), then shows it in the log to check or edit; logging the same activity again on the same day opens the entry already there.

**Storage, device only:** `localStorage`, like the guest plan, one log per owner: the guest's under `solara_vitamin_d_log`, each account's under `solara_vitamin_d_log:<uid>`; validated with Valibot on every read (bad entries dropped), at most 1,000 entries, and entries dated more than 365 days before today pruned on every read and write; the first save asks the browser to keep the site's storage (`lib/persistent-storage.ts`, #170).
It is in the account page's data download (a `thisDevice.vitaminDLog` section, since the log is on this device, not the account), downloadable from the log itself (for guests), and removed by "Delete all" in the log and by the account's deletion (with every other `solara_` entry, except other accounts' logs).
Signing out or another account signing in only hides an account's log, since each reads its own key, and signing back in to the same account shows it again: on a device-only log it is the person's only copy (coordinator, 2026-11-01).
A guest who signs in hands the guest log to the account (`adoptGuestVitaminDLog`, with the guest plan in `loadAccountPrefs`), so no later guest on the device sees it.
Nothing is sent to a server.

**Switch:** `NEXT_PUBLIC_VITAMIN_D_LOG`, compiled in by `next.config.ts`: on unless it is `0`, so on in development, CI and production; the repository variable `VITAMIN_D_LOG=false` turns it off in a deploy.
Off hides the entry and "Log it"; stored entries stay untouched.

**Placement and loading:** a "Vitamin D log" button under the dashboard's estimate cards (and after dark, where those cards hide), opening a dialog like the other dashboard dialogs (`ActivityModalShell`); the log, its text and the Valibot schema load only when it opens (`components/deferred.tsx`), so the first-load budgets hold with their headroom and are not raised.

**Languages:** English and Spanish (`messages/vitamin-d.ts`, `messages/es/vitamin-d.ts`); the Spanish safety and estimate wording joins the native-review sheet ([es-review.md](i18n/es-review.md)).

**Acceptance:** core calculation tests shared with the card (the card's minutes give 1,000 IU in the log), storage and pruning tests, an end-to-end "log a session, see totals, edit, delete, reload persists" in both languages, keyboard and screen reader checks, harness screenshots at 320, 390 and 1280 px, light and dark, in both languages, and the first-load budget tests passing unchanged.

**Defaults the owner may change:** the switch on in production (device-only storage holds no account data); the four skin presets and their factors; sunscreen as UV / 2.5; the 600 IU comparison; keeping each account's log on the device, hidden after a sign-out; pruning after a year.

**Not in this step:** account sync (C10, not built for now, decision "Vitamin D log sync"), shade and surface (the session's UV is the forecast's), sessions from Scheduled calendar events (switched off until Google's review).

**As built:**

- Calculation: `packages/core/src/vitamin-d.ts` (the card's terms and `vitDMins`, moved here from `weather.ts`) and `packages/core/src/vitamin-d-session.ts` (each session's estimate, built on those terms; apart so it stays out of the first load; `SUNSCREEN_UV_FACTOR` in `recommendation.ts` is the plans' 2.5, now named); entries, checks, pruning and totals: `packages/core/src/vitamin-d-log.ts`.
- Browser: `lib/vitamin-d-log.ts` (storage), `lib/vitamin-d-switch.ts` (the switch alone, in the first load), `lib/vitamin-d-owner.ts` (the key per owner and the guest log's hand-over), `lib/vitamin-d-view.ts` (the form and "Log it" entries); the dialog `components/vitamin-d/`, loaded by `components/deferred.tsx`; the dashboard button `components/dashboard/VitaminDLogButton.tsx`; "Log it" on `components/dashboard/ActivityCard.tsx`, which logs the slot `planActivityDay` recommends for the whole day.
- The account page's download adds `thisDevice.vitaminDLog`; the privacy policy (English and Spanish) says where the log is kept and when it is removed.
- Tests: `packages/core/src/vitamin-d.test.ts` (the card's minutes log as 1,000 IU for every skin type and UV), `packages/core/src/vitamin-d-log.test.ts`, `lib/vitamin-d-log.test.ts`, `lib/session.test.ts` and `lib/account-local.test.ts` (who sees the log after a sign-out, another account, a guest's sign-in and a deletion), `.github/scripts/check-public-env.test.mjs` and `staging-target.test.mjs` (the switch), `tests/e2e/vitamin-d-log.spec.ts` (log, totals, edit, reload, delete and Undo, "Log it" once, by keyboard, in both languages) and `tests/harness/vitamin-d-log.spec.ts` (both languages at 320, 390 and 1280 px, light and dark, with axe).

### 49. Budget guard on its own (BUDGETGUARD, built)

The critical finding of the plan review (`handoff/plan-review.md`, finding 1): the budget kill switch is the `budgetAlert` Function, which deployed only with every Function, so Blaze before the Pro launch had budget emails but no spending limit ([PLAN.md](PLAN.md) step C4).

- **Goal:** Blaze gets a real spending limit from the day billing is attached, without the other Functions, their secrets (Stripe, Open-Meteo, the trial history key) or their setup.
- **Entry point sets:** `functions/src/index.ts` loads every Function, or with `SOLARA_FUNCTION_SET=budget-guard` only `functions/src/ops/budget-guard.ts` (`functions/src/function-set.ts`).
  A set is needed because `firebase deploy` asks Secret Manager for every secret the loaded source declares, whatever `--only` selects; the guard set declares no secret and loads no other feature's code (tested).
- **Deploy:** the `ENABLE_BUDGET_GUARD` repository variable runs the **Budget guard** job in `deploy.yml` while `ENABLE_BLAZE_FUNCTIONS` is off: it refuses to run without `BUDGET_ID` and `BUDGET_SERVICE_ACCOUNT` (`.github/scripts/budget-guard-env.mjs`, which the full Functions job now also runs), checks that the deploy loads the guard alone with no secret, and deploys `--only functions:budgetAlert`, so no other function is ever touched.
  The full Functions job checks that it loads every Function, and ships `budgetAlert` in place when Functions are switched on.
  Hosting does not wait for the guard (default, owner may change): a failed guard deploy fails the run without holding back the site.
- **Kill switch logic:** each tier's decision is a pure function (`decideBudgetActions`), unit-tested at 50%, 100% and 300%; a notification from an older budget period than the recorded one no longer changes the cost guard (Pub/Sub does not keep order), though it can still detach billing.
- **Dry run:** `infra/budget-dry-run.sh` publishes a test budget message for a period that has already ended (read, then `--apply`), refuses the detach level without `DETACH_TEST=true`, and prints the log query ([runbook](RUNBOOK.md#test-the-guard)).
- **Tests:** `functions/test/budget-guard.test.js`, `.github/scripts/budget-guard-env.test.mjs`, the workflow checks in `.github/scripts/production-guards.test.mjs`, `.github/scripts/check-functions-params.test.mjs`; locally, the guard set on the Functions, Pub/Sub and Firestore emulators ignored another budget's message, warned at 50% and engaged at 100%.
- **Owner:** checklist step C3 (roles, `ENABLE_BUDGET_GUARD=true`, the dry run), with Blaze (O14).

### 50. Quality fixes from the tenth review (QAFIX10, built)

The fixes for `handoff/review10-qa10.md` (REVIEW10 QA, main at `a77907a`); each bug was reproduced first in the closest end-to-end setting.

- **H1 place search in Spanish:** the place search (the free API and the `placeSearch` proxy, which accepts only `en` or `es`) and the reverse lookup ask in the page's language, so "Ciudad de México" and "Nueva York" find their cities, and every search asks for 10 matches and ranks them by order of magnitude of population, populated places before countries and airports, so no village of 313 people comes before a city of millions (`rankPlaces` in `lib/geocoding.ts`).
- **M1 first-load budgets:** measured on a production-like build (`npm run test:e2e:budget`, CI's static export job): on `a77907a` it read 192.38 KB in English and 218.53 KB in Spanish, the live site's 192.40 and 218.54, against 192 and 218.
  Each Spanish namespace beyond the opening screen's is now a chunk of its own, fetched with the part that reads it (`withMessages`, checked by `messages/i18n.test.ts`); the activity plan's text loads with it; the account document's Firestore code (`lib/account-prefs.ts`) and the calendar file writer left the first load.
  After: 190.7 KB in English and 196.1 KB in Spanish (the English goal of 3 KB of room is not met yet: Valibot, about 3.5 KB of the first load, is the next lever).
- **M2 flaky tests:** the closed-popup test waits for each Google popup to have read its outcome (the fake logs them), and the Microsoft redirect page's own test keeps the page open (Firefox closed it, 3 of 15 runs) and listens before the popup.
- **M3 burn time (default, owner may change):** decision "Burn-time fit" below; vitamin D card (owner, 2026-11-01): it states the dose, about 1,000 IU on arms and legs, with its source; the 0.3 times the burn time model stays.
  Item 56 replaced the warning with the burn-time fit.
- **L1-L9:** the account page and the 404 page open without layout shifts (the gate keeps the page's height and waits for the font; the 404 page preloads it; the account page keeps the signed-out card's place), Spanish tab titles on the 404 and share target pages, Spanish wording (start ranges, "cucharaditas", "un caballito", the language hint, US$ prices), one time-range style, durations that never wrap their unit, setup's burn times in the duration style, "+ Add activity", and the UI harness fails on any axe violation (audited from the top of the page).
- **Tests:** `lib/geocoding.test.ts`, `functions/test/forecast-proxy.test.js`, `tests/e2e/languages.spec.ts`, `tests/e2e/budget/first-load.budget.ts`, `messages/i18n.test.ts`, `packages/core/src/sun-safety.test.ts` (the burn-time check, since item 56), `packages/core/src/briefing.test.ts`, `tests/e2e/guest.spec.ts` (layout shifts), `lib/static-pages.test.ts` and `tests/harness/review10-quality.spec.ts` (both languages at 320, 390 and 1280 px, light and dark).

### 51. New findings from the tenth review's verification (NEWFIX10, built)

The fixes for the new findings N1-N9 of `handoff/review10-verify10.md` (REVIEW10 VERIFY10); each was reproduced first with the review's probes (`handoff/review10-probes/verify10/`) or a test that failed before the fix.

- **N1 forecast hours across a daylight saving change:** Open-Meteo labels every hour with the one UTC offset in force when the forecast is fetched (`utc_offset_seconds`), so the days after a clock change were an hour off everywhere.
  `forecastClock` in `packages/core/src/forecast.ts` turns each label back into its instant with that offset and then into the place's wall clock, for the app, the calendar feed and the morning alerts alike, so every window, peak, "protect until", alert, reminder and feed time is right in both hemispheres.
  On a change day the skipped hour has no row and the repeated hour keeps its first; a response without the offset (an older cached copy) is read as written.
- **N2 a tab open across a deploy:** when code the person asked for (sign-in's Firebase, a dialog) fails to load, `lib/stale-build.ts` asks the server for that very file with a `HEAD` request; a 404 means a newer version is live, so the page reloads once to it and then says "Solara was updated while this page was open, so it reloaded" (with "Choose Sign in again to continue" after a sign-in).
  Offline nothing reloads, a second failure within a minute does not reload again, and sign-in's message now says what failed: the connection, a fresh update, or a plain retry.
  Everything entered is already kept (the guest plan in this browser, an account's in Firestore) and the address stays, so the reload loses nothing (default: a reload on the click that failed, not a prompt; the service worker still deletes the old version's caches).
- **N3 social cards:** `scripts/og-images.mjs` draws `public/og-image.png` and `public/og-image-es.png` from the landing page's title and heading and the sun mark, fully inside the frame; Spanish pages point `og:image` and `twitter:image` at the Spanish card.
- **N4 guest plans in Safari:** after setup as a guest, Solara asks the browser for persistent storage (`requestPersistentStorage` in `lib/guest.ts`; not in Firefox, which would show a prompt, default), and the landing and setup now say the plan is saved in this browser and offer sign-in to keep it, instead of promising it stays (Safari can still clear a site after 7 days without a visit).
- **N5 the "dark" burn dose:** `SKIN_BURN_BASE.dark` is 40 (600 J/m2, the low end of type V's typical 600-1,000 J/m2) instead of 50 (750 J/m2), with the source in the code (Snatchfold, J Cosmet Dermatol 2019, table 1); every type now sits at or near the low end of its range.
- **N6 the hourly strip:** a toolbar with one Tab stop (a roving tabindex): Tab reaches the highlighted or current hour, and the arrow keys, Home and End move between hours and select the one they land on.
- **N7 hours outside 6:00-20:59:** `plannableHours` widens the day to every hour the sun is up at the forecast's position, so a polar day keeps its evening and Kashgar its hour after 21:00.
- **N8:** `/account/` left the sitemap and is marked `noindex`.
- **First load:** these fixes add about 1.5 KB to a guest's English first load (190.7 to 192.2 KB, Spanish 196.1 to 197.7 KB), since the forecast clock, the deploy recovery (which cannot load on demand: on-demand code is what fails) and the strip's keyboard run on the opening screen; the storage request loads on demand, and the update notice stays in the first load so it shows even when nothing else can load. The English budget moved from 192 to 193 KB (default, owner may change; decision "First-load budget").
- **N9 city months:** the hours column and the category come from the same typical day, so a "Low" month no longer lists moderate hours; one that most days still reach UV 3 reads "Some days".
- **Tests:** `packages/core/src/forecast-dst.test.ts` (a US spring-forward and fall-back week, Sydney both ways, polar day, Kashgar), `lib/forecast.test.ts`, `functions/test/feed-sun.test.js`, `tests/harness/daylight-saving.spec.ts` (the dashboard reading a forecast fetched before the change), `lib/stale-build.test.ts`, `tests/e2e/integrations/deploy-while-open.e2e.ts` (a deploy between page load and sign-in, or opening Settings; no loop; offline), `tests/e2e/guest.spec.ts` (the strip by keyboard, the storage request), `tests/e2e/landing.spec.ts`, `tests/e2e/spanish-pages.spec.ts` (the cards, the sitemap), `lib/og-image.test.ts`, `lib/guest.test.ts`, `lib/city-pages.test.ts`, `lib/uv.test.ts`.

### 52. Guest first-load headroom without Valibot (HEADROOM, built)

The guest first load was 192.54 KB gzip in English against a 193 KB budget and 198.08 KB in Spanish against 218 KB, so every new dashboard feature fought for bytes; REVIEW10 QA M1 measured Valibot at about 3.5 KB of it.
It is now 187.82 KB in English and 193.21 KB in Spanish, and the budgets are 190 KB and 196 KB.

- **Measured first:** a per-module breakdown of both languages' first load from source maps, with the gzip each module costs (what leaving it out saves), and what the first screen does not need; Next.js, React and Turbopack's runtime are about 131 KB of it and fixed.
- **Valibot loads on demand (about 4.6 KB with the preferences schema, less the checks that replace it):** validation at every boundary stays.
  The Open-Meteo response and the forecast cache are read by hand-written checks (`readOpenMeteoResponse` in `packages/core/src/forecast.ts`, `lib/cache.ts`), fuzzed against the Valibot schemas they replace with identical output on 40,000 responses and 100,000 stores, and the Functions' response contract wraps the same reader.
  A plan read from this browser, a guest's or an account's copy, is used as stored only when it is exactly what the preferences schema would return (`lib/stored-plan.ts`, a strict check that repairs nothing); any other plan (an older one, or one changed outside Solara) loads the schema, is repaired as before and is saved repaired (default: a plan from a newer version is read but never rewritten).
  Property tests hold the check to the schema itself: over 30,000 changed guest plans and 30,000 changed account copies it accepts only plans the schema returns unchanged, and every such plan the schema writes; 43 deliberate weakenings of the check each fail them.
  An account's copy is checked too so that an installed Solara still opens a signed-in account offline from the app shell's precached scripts (the first version loaded the schema for it, which `tests/e2e/signed-in/offline.e2e.ts` caught).
  The constants, version rules and `planningFor` moved out of the schema's module (`prefs-rules.ts`, `planning-for.ts`, `coordinates.ts`, `plain-record.ts` in core), and the preset catalog out of `tiers.ts` (`presets.ts`; the check reads only `preset-names.ts`, kept equal to the catalog by `presets.test.ts`).
- **Also on demand:** Google sign-in's popup flow (`lib/google-sign-in.ts`, loaded on the button's first hover, focus or press), the code and notices for a return from Stripe Checkout (`lib/checkout-return.ts`, only with `?checkout=`; the notices moved to the pricing words), and the forecast proxy's branch, compiled out while the proxy is off.
- **The crash page's words are their own module (`messages/crash.ts`):** Next loads `app/global-error.tsx` with every page, and sharing `messages/static.ts` and `clsx` with the opening screen made both chunks carry both.
- **Chunking varies:** Turbopack decides how the opening screen's modules split into chunks; during this work two of them merged and unmerged between builds, which moved the total by about 1.3 KB either way (186.85 KB English with the merge, 187.82 KB without; the figures above are without).
- **Unchanged for people:** `/app/` at 320 px in both languages, light and dark, for a guest plan as saved, an older plan and a plan with an activity, is pixel-identical before and after.
  On the production-like build with slow 4G and 4x CPU throttling (median of 9 runs, interleaved), first contentful paint stayed at about 660 ms and the hourly strip shows sooner: 2,139 to 2,085 ms in English, 2,294 to 2,234 ms in Spanish; a plan that needs repair shows it about 150 ms later, once.
- **Guards:** the budget test fails if Valibot, the Firebase SDK, Auth, Firestore or Google Analytics is among a guest's first scripts, after checking each is still recognised in the build (`tests/e2e/on-demand-modules.ts`); `tests/e2e/guest.spec.ts` sets up through the app, reloads with and without an activity and checks no Valibot loads.
- **Tests:** `lib/stored-plan.test.ts`, `lib/guest.test.ts` (a saved plan read without the schema, a changed plan repaired and kept repaired, a newer one never rewritten, malformed plans rejected), `lib/cached-account.test.ts` (the same for an account's copy), `lib/cache.test.ts` (every hour field out of shape), `packages/core/src/core.test.ts` (field by field), `packages/core/src/presets.test.ts`, `tests/e2e/budget/first-load.budget.ts`, `tests/e2e/guest.spec.ts`.

### 53. Em dash guard and a one-line header place name (POLISH2, built)

Two small cleanups.

- **No em dash anywhere:** the owner's rule is never to use the em dash (U+2014); 21 were left in comments and test names in `lib/` and `packages/core/`, and are now a colon, a comma or parentheses; a harness check that the sunscreen timer shows none now writes it as an escape.
  No user-facing copy changed (the catalogues in `messages/` already had none, which `messages/i18n.test.ts` checks).
  `npm run check:dashes` (`.github/scripts/check-dashes.mjs`, run by `npm run lint` on every pull request) fails on the character or its HTML entities in any tracked or new file outside generated ones (CHANGELOG files, lockfiles and `AGENTS.md`).
- **The header's place name keeps one line:** at 320 px in Spanish, "Los Angeles" wrapped to two lines beside "Iniciar sesión" (REVIEW10), because item 31 let the name take a second line.
  The name now stays on one line at every width and ends in an ellipsis when the controls leave too little room; the full name stays the place button's accessible name and is its title.
  On phones the row's gaps and the place button's side padding tighten by a few pixels, so "Los Angeles" reads in full at 320 px beside "Iniciar sesión", and "San Francisco" and "Rio de Janeiro" from 390 px; "Ciudad de México" and "San Luis Obispo, California" end in an ellipsis beside a guest's Spanish controls.
- **Tests:** `.github/scripts/check-dashes.test.mjs`; `tests/harness/dashboard-polish.spec.ts` checks six short and long names in English and Spanish, as a guest and on Pro, at 320, 390 and 1280 px in both themes: one line, an ellipsis when cut, the full name as the accessible name and title, which names must read in full, no overlapping controls and a single-row header.

### 54. Place that follows the phone (TRAVEL, built)

[PLAN.md](PLAN.md) Phase 8, item 1, and the third of Review 10's ranked features (`handoff/review10-qa10.md`): travellers get the saved city's UV today without noticing, the same harm as H1.

**Status:** spec written and built 2026-11-01.

**Goal:** the forecast on screen is for where the person is, or they can see at a glance that it is not, and switching between the places they care about takes one tap.

**Words:**

- *Home* is the plan's own place (`location` in the preferences): the one setup and Settings, Location, set, and the one the server uses.
- *Saved places* are home plus the places kept for quick switching (`savedLocations`).
- *The shown place* is what the app forecasts and plans for on this device: home, unless a visit is on.
- *A visit* is another place shown on this device for a while (a trip, or a look at a saved place), kept in this browser only; it never changes home.

**Saved places and the place menu:**

- Limits, home included (`TIER_LIMITS.savedLocations` in `packages/core/src/tiers.ts`): 5 for guests and Free accounts (home plus 4 more), 12 for Pro (unchanged); a guest had 1 and a Free account 3.
- The header's place name opens a small menu (the existing location panel, loaded on demand): "Back to <home>" first while a visit is on, then home (marked as home) and the other saved places, the shown one marked as current (`aria-current`, a check and "Showing" in words), each one tap to show, the others removable; "Save" for a shown place that is not saved yet and "Set as home" for a shown place that is not home; "Use my location" (asks for permission only on that tap); the place search.
- Showing a saved place, a searched place or "Use my location" starts a visit; it never changes home.
  "Set as home" (or Settings, Location) changes home, keeps the old home as a saved place when there is room, and ends the visit.
- A place picked in the search is saved when there is room, as before.
- Opening the menu no longer puts the cursor in the search field, so a phone's keyboard does not cover the places; Tab reaches it.
- Escape closes the menu and returns focus to the place name.

**While a visit is on:**

- The header's place name shows a plane icon in the accent colour, and its accessible name says "Visiting <place>, home is <home>"; the menu opens with "Back to <home>".
- Everything that depends on place follows the shown place: the forecast, activity windows and plans, the hero, the daily briefing, the burn and vitamin D estimates, the vitamin D log's forecast UV, the week calendar, the .ics export and Google Calendar adding (their time zone is the forecast's), event places' search bias and shares.
- The server keeps using home: the live calendar link, the morning alert, the free daily UV push and event heads-ups, until the person sets the visited place as home.
  The place menu says so for a signed-in account, and the calendar link card says so during a visit (English and Spanish).

**The travel prompt:**

- When the app opens (and when it comes back to the foreground after at least an hour), and only when location permission is already granted (`navigator.permissions.query`; without the Permissions API, or with "prompt" or "denied", nothing happens and nothing is asked), the app reads the device position once (low accuracy, a cached position up to 10 minutes old, 15 seconds at most).
- If the position is more than 50 km from the shown place (great-circle distance, `TRAVEL_PROMPT_DISTANCE_KM`), it names the nearest place: the closest saved place within 50 km of the position, or else the place the existing reverse lookup gives in the page's language (`lib/geocoding.ts`, #168); if the lookup fails, nothing shows.
- It then shows a calm banner above the dashboard: "You seem to be in <place>. Show UV here?" with "Switch" and "Not now".
  "Switch" starts a visit there (or, when the place is home, ends the visit); "Not now" hides it and stays quiet for 24 hours anywhere within 50 km of that place.
- The decision is one pure function in core (`decideTravelPrompt` in `packages/core/src/travel.ts`), shared with the future Android app.
- The banner, the permission check, the distance and the lookup load on demand after the page has loaded; the first load keeps only reading the stored visit and the header's icon.

**Storage and privacy:**

- Saved places sync for an account in the preferences document, as before; `firestore.rules` now also range-checks each saved place's coordinates (-90 to 90, -180 to 180), with the list capped at 5 on Free and 12 on Pro and names at 120 characters, within the rules' expression budget.
  They are in the account data download (the preferences section) and deleted with the account, as before.
- A guest's saved places stay in the guest plan in this browser.
- The visit and the "Not now" areas are kept only in this browser (`solara_travel`), for the owner who made them (a guest, or an account), never sent to Solara: the visit as the chosen place's name and coordinates rounded to 2 decimals like every saved place, and each "Not now" area as coordinates rounded to 1 decimal (about 10 km) with its end time, at most 20.
  The device position itself is never stored; it is rounded to 2 decimals before the reverse lookup, as "Use my location" already does.
  Signing out, another account signing in and deleting the account remove it; the account page's download includes it (`thisDevice.travel`).
- The privacy policy, in English and Spanish, says that with location permission already allowed Solara checks the device's position when it opens, only to offer the forecast there, and what it keeps.

**Defaults the owner may change:** 5 saved places (home included) for guests and Free, 12 for Pro; 50 km; "Not now" for 24 hours within 50 km; a check on opening and after an hour in the background; a visit lasts until the person ends it (no expiry); showing any place other than home from the menu is a visit; the server uses home.

**Not in this step:** following the phone in the background or changing home automatically; the server's alerts following a visit; a visit synced across devices.

**Acceptance:** unit tests for the distance and the prompt decision (far, near, a nearby saved place, a dismissed area, an expired dismissal, the shown place already where the device is); storage tests (owner, rounding, pruning, bad data); rules tests (range, length, the new caps, the expression budget); end-to-end tests on the export with a mocked position: permission granted far away (banner, Switch, everything follows, Back to home), near (no banner), denied or not yet asked (no banner, no permission prompt, "Use my location" asks on tap), and "Not now" (no banner after a reload that day, the banner again the next day); keyboard and screen reader checks for the menu; harness screenshots at 320, 390 and 1280 px, light and dark, in both languages; the first-load budgets passing unchanged.

**As built:**

- Core: `packages/core/src/travel.ts` (`distanceKm`, `decideTravelPrompt`, the "Not now" areas) and `samePlace` in `coordinates.ts`; `TIER_LIMITS.savedLocations` 5, 5 and 12.
- Browser: `lib/travel-place.ts` (the visit, in the first load, read by hand), `lib/travel-check.ts` (permission and lookup, on demand), `lib/device-position.ts` (the position, shared with every "Use my location"), `lib/travel-areas.ts` ("Not now" and the download), `lib/use-travel-prompt.ts` (when to check), `lib/places.ts` (home and saved places), `lib/place-context.ts`; `namedLocationAt` in `lib/geocoding.ts`.
- UI: `components/App.tsx` gives the shown place to the dashboard and the calendar and keeps home in the plan (a part that hands the shown place back saves home), `components/LocationPopover.tsx` (the plane and the screen reader's name), `components/LocationPanel.tsx` (the place menu, a labelled non-modal dialog), `components/TravelBanner.tsx` (on demand, not preloaded), the calendar link card's note and Settings, Location's home note.
- A guest's saved places now stay in the guest plan (`asGuestPrefs`) and carry into a new account on its first sign-in (`newAccountPrefs`), within Free's limit.
- Rules: each saved place's coordinates are range-checked with one `math.abs` per coordinate, the cheapest check found; the realistic multi-list write test now holds 8 activities with 3 saved places in one write (4 before), and new tests hold a guest plan at the Free caps creating an account and a Free account writing every list at its cap.
- Tests: `packages/core/src/travel.test.ts`, `lib/travel-place.test.ts`, `lib/places.test.ts`, `lib/guest.test.ts`, `lib/session.test.ts`, `lib/privacy-policy.test.ts`, `functions/test/emulator/firestore.rules.test.js`, `tests/e2e/travel.spec.ts` (far, near, near a saved place, not asked, denied, "Not now" and the next day, the menu by keyboard, both languages) and `tests/harness/travel.spec.ts` (the banner, a visit's header and menu, the menu at home, both languages, 320, 390 and 1280 px, light and dark, with axe).

### 55. Legal list and the "not medical advice" qualifier (LEGAL, built)

The owner's decision (2026-11-01): a lawyer review will not happen for a long while, so Solara uses best judgement now and keeps a list of what a lawyer should eventually look at.

**Status:** built.

- [LEGAL_REVIEW.md](LEGAL_REVIEW.md) lists 22 items (L1-L22) from PLAN O5, O16 and O20, the owner to-do, these decisions, the plan review and the review reports, each with what it is, the risk in plain words, the best-judgement default in place and when it becomes urgent, grouped by urgency and marked as not legal advice.
- The terms (English and Spanish, dated November 1, 2026) have a "Not medical advice" section: estimates for planning and tracking, not a diagnosis or treatment; who should ask a health professional; no guarantee against sunburn, skin damage or heat illness.
- The app shows a short "not medical advice" line and the same qualifier (`healthQualifier` in `messages/app.ts`) after the dashboard footer, setup's skin type step, the sunscreen guide, the vitamin D log and Settings' skin type help; the landing page and city pages end with it (`site.disclaimer`); the new Spanish lines are on the review sheet.
- Decisions recorded: "Lawyer review", "Not medical advice", "Vitamin D log sync" (device only for now) and "Light sensitivity" (one factor, no medical detail stored).
- Tests: `messages/health-qualifier.test.ts` (the static pages' copy matches word for word and names every case), `lib/privacy-policy.test.ts` (the terms' section and its review-sheet lines), the onboarding e2e test, and `tests/harness/health-qualifier.spec.ts` (every placement in both languages at 320, 390 and 1280 px, light and dark, with axe; `QUALIFIER_SHOTS=<folder>` saves a copy of each).

### 56. Burn-time fit and fuller sun-safety advice (FIT, built)

[PLAN.md](PLAN.md) Phase 8, items 2 and 4, and Review 10's ranked features 5 and 7 (`handoff/review10-qa10.md`): item 50's warning says an activity outlasts the burn time, but not what makes it fit, and the advice names sunscreen and shade but not a hat or sunglasses.

**Status:** spec written and built 2026-11-01.

**Goal:** every planned activity says plainly whether it fits unprotected at the UV of its slot, and if not, what makes it fit; the advice names the right protection for the UV level, and only that.

**The fit (one decision in `packages/core/src/sun-safety.ts`, shared by the activity cards, the hero, the daily briefing, the Pro morning alert and the future Android app):**

- The UV it is judged at is the highest UV the skin gets during the slot: each hour's planning UV (clear sky unless the activity counts on clouds, with its shade and surface, as the plans judge windows), over the hours the slot touches.
  For the briefing's lowest-UV window, the activity is placed where that UV is lowest inside the window, so the briefing never warns about a window the card shows fitting.
- The skin type is the plan's: the person's, or in group mode the most sensitive person's (`planningFor`).
- Three verdicts, by the activity's duration, each with a third of the burn time in hand (`FIT_MARGIN`, two thirds: burn times are rough, and an activity that ends right at the estimated burn has no margin; the vitamin D estimate stays at 0.3):
  - *Fits unprotected*: it lasts at most two thirds of the burn time without sunscreen (`burnMins`), or the UV is under 0.5.
  - *Fits with sunscreen*: it lasts at most two thirds of the burn time with sunscreen, which is the burn time at the UV divided by `SUNSCREEN_UV_FACTOR` (2.5, the SPF 30+ the plans already count on).
    It names the SPF of the sunscreen guidance (item 45: SPF 30+, or 50+ at UV 8 or more or for skin types I and II; never less than 30) and the reapply interval when the activity lasts longer than it (every 2 h, or every 1 h 20 min for swimming, surfing and paddleboarding).
  - *Too long even with sunscreen*: longer than that; the card offers to split it, or names the first slot in the day's windows where it fits (with sunscreen at most), "move it to 5pm-5:45pm".
- Whether the activity was planned with SPF does not change the verdict: an activity planned with sunscreen at a raised UV limit can still be too long even with sunscreen, and now says so.

**Where it shows:**

- *Activity card:* one line in the recommended slot's box, or on the card where the slot would be when the slot is already on the calendar or there is only a best window, for every verdict:
  - "Fits without sunscreen: you'd burn in about 1 h 10 min." (UV under 3), or "Use SPF 30+ at this UV: without it you'd burn in about 1 h 10 min." (UV 3 or more, one instruction, as the guidance advises sunscreen from 3 whatever the duration);
  - "Fits with SPF 50+, reapplied every 2 h: without it you'd burn in about 38 min.";
  - "Too long even with SPF 50+ (you'd burn in about 1 h 35 min): split it, or move it to 5pm-5:45pm." or "... split it into shorter sessions."
  - The card's burn time row reads the slot's UV, the one the fit is judged at ("Burn time at UV 3.3: about 45 min"), so the card never shows two burn times; without a slot or window it reads the UV limit, as before.
  - The card's sunscreen amount row shows whenever the slot's verdict needs sunscreen or the UV limit is 3 or more, as now.
- *Hero:* the same line, only when the slot needs sunscreen or is too long (the hero stays short).
- *Daily briefing and Pro morning alert:* one line after the window, only when the lowest-UV window needs sunscreen or is too long: "Running needs sunscreen to stay well within your burn time: SPF 50+" or "Running is too long for your skin even with SPF 50+: split it into shorter sessions, or plan it for a lower UV".
  It replaces item 50's warning line; the morning alert's text is the briefing's, so it changes with it.
- Item 50's separate warning (`BurnTimeWarning`, `outlastsBurnTime`) is removed: the fit line carries its safety meaning in every place it showed.

**Fuller advice ("slip, slop, slap, seek, slide"):**

- By the whole-number UV index (the WHO categories): under 3 (Low), nothing beyond "little sun protection" (no gear); 3 to 7 (Moderate, High), sunscreen, a hat and sunglasses (and a shirt in the guidance); 8 or more (Very high, Extreme), shade around midday as well.
- *Briefing's advice line:* "Wear a hat, sunglasses and sunscreen while UV is moderate or higher, from 10am to 4pm"; on a day that reaches very high, "Seek shade while UV is very high or extreme, from 11am to 3pm, and wear a hat, sunglasses and sunscreen" (the clear-sky variants keep their "if the sky clears").
- *Sunscreen guidance (the timer's "How much sunscreen?"):* after the SPF line, "Add a shirt, a hat and sunglasses, and shade at midday." (3 to 7) or "Add a shirt, a hat and sunglasses, and stay in the shade around midday." (8 or more); nothing on a low day.
- *Settings, Sun profile:* the rule for any day, "From UV 3, also wear a shirt, a hat and sunglasses; from UV 8, stay in the shade around midday."
- *Free daily UV push:* "Sunscreen, a hat, sunglasses and shade while the UV is moderate or higher."
- Sources (WHO's Global Solar UV Index guide and Cancer Council's "Slip, Slop, Slap, Seek, Slide") go into [SUNSCREEN.md](SUNSCREEN.md).

**Languages:** English and Spanish; every new safety message is marked for review and listed in `docs/i18n/es-review.md`.

**First load:** the budgets stay at 190 KB (English) and 196 KB (Spanish).
The briefing's fit decision and its two sentences ship in the first load (the briefing is on the opening screen); the card's sentences, the hero's line, the later-slot search and the guidance's gear lines load with the activity plan, the timer and Settings, which already load on demand.

**Data and privacy:** nothing new is stored; the rules and the privacy policy are unchanged.

**Defaults the owner may change:** an activity fits only within two thirds of a burn time (`FIT_MARGIN`); the fit is judged at the slot's highest UV (not the dose over the slot); sunscreen counts as 2.5 times the burn time; the briefing and hero speak only when sunscreen is needed; the card offers the first slot where it fits with sunscreen at most; a shirt is named in the guidance and Settings but not in the briefing's line, to keep it short.

**Not in this step:** changing the plans themselves (a lower UV limit for the skin type), a light-sensitivity factor (Phase 8 item 3), the event heads-ups' own burn note.

**Acceptance:** core unit tests for the fit across skin types, UV levels, durations, water activities, group mode and the later-slot search; briefing and Functions morning alert and daily push text tests in both languages; the activity card, the recommended slot, the hero and the advice in harness screenshots at 320, 390 and 1280 px, light and dark, in both languages, with 0 axe violations; the first-load budgets passing unchanged.

**As built:**

- Core: `packages/core/src/sun-safety.ts` (`burnFit`, `peakUVIn`, `bestFitIn`, `sunSafetyLevel`, `isWaterActivity`, and `spfAdvice`, moved from `sunscreen.ts`, which re-exports it); `ActivityDayPlan.fit` and `fitMove` in `packages/core/src/next-slot.ts`; `DailyBriefing.fit` and `lines.fit` in `packages/core/src/briefing.ts` (replacing `outlastsBurn` and `lines.outlasts`); `burnFitText`, `sunGearText` and `sunGearRule` in `packages/core/src/sunscreen.ts`; `outlastsBurnTime` is gone.
- UI: `components/dashboard/BurnFitLine.tsx` (replacing `BurnTimeWarning`) in the recommended slot, the card and the hero; the briefing's fit row; the gear line in the sunscreen timer's guide and Settings, Sun profile.
- Words: the card's sentences in the `sunscreen` namespace (on demand), the briefing's in `briefing` (first load), the push's in `server`; English and Spanish, each new safety message in `needsReview` and `docs/i18n/es-review.md`.
- First load (`npm run test:e2e:budget`): 188.56 to 189.13 KB in English and 193.98 to 194.62 KB in Spanish, against the unchanged 190 and 196 KB.
- The harness gained `group=on` ("Plan for a group" with Me and Maya) and `solaraHarnessPlace`, which shows another place without a reload; `captureScreen` can audit one part of a page.
- After review: an activity fits only within two thirds of a burn time (it said "fits" at exactly the burn time); from UV 3 a fitting activity gets one instruction, "Use SPF 50+ at this UV: without it ..." (it read "fits without sunscreen, but use SPF"); and the card's burn time row reads the slot's UV, so the card never shows two burn times.
- Also fixed at 320 px in Spanish, found in this item's screenshots: an activity window's "Atardecer · UV máximo 3.1" was cut to "Atardecer · UV má..." (it now wraps after the dot), and the card's "Tiempo hasta quemarte con UV 4" pushed "unos 25 min" to the card's edge (the label now wraps).
- Also fixed: Settings' skin type card wrapped "Clara · Fitzpatrick Tipo II" as "Clara ·" / "Fitzpatrick Tipo" / "II" at 320 px in Spanish; the dot now stays with the name and the type label stays whole (checked for every skin type in both languages in `tests/harness/sunscreen-guidance.spec.ts`).
- Also fixed: the header check in `tests/harness/dashboard-polish.spec.ts` (raised to a 90 s timeout in #174) reloaded the dashboard and audited the whole page for each of its six places; it now loads once, switches the place in place, sets each width once, audits the whole page once and the header for each other place, and runs on the default timeout.
- Tests: `packages/core/src/sun-safety.test.ts` (verdicts across skin types, UV levels, durations, water activities, a group, the presets, placement), `next-slot.test.ts` (the slot's fit and the move), `briefing.test.ts`, `alerts.test.ts` (the morning alert in English and Spanish), `daily-uv.test.ts`, `protection.test.ts`, `sunscreen.test.ts`, and `tests/harness/burn-fit.spec.ts` (each verdict on the cards, the hero, a group, the advice line and the guide, both languages, 320, 390 and 1280 px, light and dark, with axe).

### 57. Hourly UV on the hour it covers (UVHOUR, built)

Open-Meteo's `uv_index` and `uv_index_clear_sky` are the mean of the hour before their label (https://open-meteo.com/en/docs), but Solara read them as the hour after it, so mornings looked about an hour safer than they are and "protect from" came 21 to 41 minutes late in time zones a whole number of hours from UTC.

- `hourlyValues` in `packages/core/src/forecast.ts` puts each value on the hour it covers, matched by its label's time, for the app, the calendar feed and the alerts alike.
  The forecast's last hour (the last two in Newfoundland) has no value and is not planned in.
- In the other time zones (India, Nepal, Iran, central Australia, Newfoundland and more), Open-Meteo looks the values up with the offset cut to whole hours but labels them with the true one (https://github.com/open-meteo/open-meteo/issues/2163): in India the value labelled 10am is the mean from 9:30 to 10:30.
  There `hourlyValues` gives each hour its share of the two values that cover it and follows the curve through the values on either side, since a straight mix reads the top of the day about 0.1 too low under a clear sky and more with broken clouds.
  The curve never goes above the clear-sky UV or below both of the hour's values.
  #215 (2026-12-24) missed this, so protection started and ended about half an hour too early in India (about 45 minutes in Nepal), and ended while the clear-sky UV was still 3.1 to 3.7 on average.
  In Newfoundland it started and ended about half an hour too late, so it started when the clear-sky UV was already 3.1 on average.
  Before #215 those times were right in India, and about an hour late in Newfoundland.
  Measured on real GFS values (101 summer and winter days in 10 places, 50 and 51 summer days in Chatham and St John's), protection times in these zones are now within 6 minutes on average and 9 on the worst day; in Los Angeles and Berlin it is 5 and 8.
  The chance of rain is shared out the same way; rain or snow (item 59) goes to the hour it covers most of, the earlier one when it covers two equally, and the sky is the first one read inside the hour.
  Temperatures and cloud cover carry the same shift in these zones and stay on their label.
  If Open-Meteo moves its labels to the values' true times, nothing changes here; if it moves the values to the labels, this has to go.
- Each hour also carries its high (`highUV`, `clearSkyHighUV`): the UV at its higher edge, taken as the mean of the hour around that edge (in whole-hour zones, halfway between its own mean and its higher neighbour's).
  UV limits, the burn-time fit and the peak UV of a window, a slot or an event use it; averages, the UV strip, the day's peak and the vitamin D log keep the mean.
- The protection, shade and UV alert times read each mean at the middle of its hour (`protection.ts`).
- A peak time names the whole hour nearest the peak (`peakHour` in `packages/core/src/uv-peak.ts`): when 2pm is higher than 12pm, a peak in the 1pm hour is "around 2pm".
  The briefing, the pushes, the sun path, the strip's description and calendar events all use it.
- The device's forecast cache moved to version 3, and to 5 with the zones above (4 is item 59's), so values stored on the wrong hour are dropped.
- The city pages' typical hours of UV 3+ (`lib/cities/uv-climatology.json`) come from the Air Quality API, whose UV is the value at the hour, not a mean (https://open-meteo.com/en/docs/air-quality-api).
  #215 moved them one hour earlier by mistake, which left them about half an hour too early (about an hour in India); before it they ran about half an hour late, except in India, where they were right.
  They are now the times UV passes 3 (2.5 or more), to the nearest hour, worked out between the hourly values by `scripts/city-climatology.mjs`, and the page counts "about 8 hours" from the two times it names.
  By the sun those values are about 8 minutes later than their label; that is not corrected, so the times run about 8 minutes early.
- Known limit: for most of the UK and Ireland, Open-Meteo takes about the first two days of `uv_index` from the Met Office's 2 km model and passes its values on as they are at the label, not averaged over the hour before.
  There the hourly UV with clouds reads 35 to 40 minutes early: on a summer afternoon it is 0.3 to 0.6 too low on average and 0.7 to 0.9 at the worst hour of a sunny day, and as much too high in the morning (before #215 it read about 20 minutes late).
  "UV now" reads about 25 minutes early there, as it always has.
  Protection times, and plans unless "Account for cloud cover" is on, use `uv_index_clear_sky`, which comes from the GFS model there and is right.
  The response does not say which model an hour came from; asking for the GFS model by name (`models=gfs_seamless`) would avoid this at the cost of the finer model's clouds, and is not done.
- Tests: `packages/core/src/hourly-uv.test.ts` (the labels, zones that are not a whole number of hours from UTC, a rising morning's plan, burn fit and protection start against the day's true curve), `forecast-dst.test.ts` (Lord Howe Island's half-hour clock change) and `uv-peak.test.ts`; every fixture that stands for Open-Meteo now labels an hour's UV with its end.
  `lib/city-pages.test.ts` checks that every city's hours centre on solar noon and that the page's times and count agree.

### 58. Settings kept across devices, offline and deploys (SYNC, built)

The three high findings of the data and offline audit of 2026-12-24.
Every save wrote every setting the session held, so a tab or device left open put back old values with its next save, a skin type (and so its burn times) included.
A change made offline was lost when Solara closed before the connection returned, often with nothing on screen to say so, or was written over another device's newer one.
A tab left open across a deploy could not save its first change at all: the code for it was gone from the server, and "Retry sync" asked for the same missing file.

**Status:** built 2026-12-24.

- *A save writes only what changed.*
  The plan before and after the changes is kept (`lib/pending-changes.ts`), and what differs between the two is made, in a Firestore transaction, to the account as it is by then (`lib/account-save.ts`).
  Lists (activities, saved places, profiles, the group, hidden suggestions) merge entry by entry; where two devices change the same setting or entry, the last save wins.
  Settings counts as changed only what was changed in the dialog since it opened.
- *A person keeps their own skin type.*
  The live skin type and the person it is for are saved as one setting, so a merge never gives one person's burn times to another, also when people were added, edited, picked and removed offline.
- *A change that cannot be saved waits.*
  It stays in this browser (`solara_pending_changes`, for its own account, removed on sign-out and account deletion), the notice says so at once, and it is sent when the connection or the person comes back, or the next time Solara opens.
  A new language shows once it is saved, so nobody offline loses the page to a reload.
  A change left from an earlier visit that the rules still refuse is dropped, and the account shows as it is.
- *Other devices' changes show* when the person comes back to an open Solara (`lib/account-sync.ts`), with one read of the account at most once a minute ([COSTS.md](COSTS.md#assumptions-behind-the-estimates)).
- *A deploy cannot take the code away:* all of it is part of the signed-in account code (`lib/session.ts`), which loads before anything can be changed.
- *The rules are unchanged.*
  Activities and saved places are each written on their own, then the people with the settings about them, then everything else, so changes gathered offline stay within the expression budget (one more test in `functions/test/emulator/firestore.rules.test.js`).
- Known limits: signing out drops a change that is not saved yet, as before; an entry added on two devices past the plan's limit is kept only on the one that saved first.
- Tests: `lib/pending-changes.test.ts` (random runs of the app's own edits included), `lib/account-sync.test.ts`, `lib/prefs.firestore.test.ts`, `lib/settings.test.ts`, `lib/session.test.ts` and `tests/e2e/signed-in/settings-sync.e2e.ts` (two sessions, coming back, offline and closed, offline and back, a language chosen offline, a deploy), each of whose tests fails on the code before.

### 59. A forecast that is old or partly missing (OLDFC, built)

Four faults in what Solara says from a stored or broken forecast, each reproduced in the browser first.
Opened offline at 10:30pm, the dashboard still said "7.0 High now ... burn ~21 min" from the 10:30am reading.
A refresh whose UV series was cut short or empty replaced a good forecast, and the dashboard said "No UV data for this period" at 11am.
A stored forecast was hidden after 24 hours, although it covers ten days.
The chance of rain was applied an hour late, like the UV before item 57.

**Status:** built 2026-12-24.

- *An expired reading is never "now".*
  The live reading counts for 90 minutes; after that "now" is the forecast for the current hour, and the readout and the hour's bar name the hour ("at 3pm") in place of "now".
  Each stored day also keeps its hours outside the plannable ones (`night`), which only "now" reads, so the night has a real value and nothing is ever planned in it.
  When the forecast has no value for the hour, the readout says "No data", without a burn time, and the header shows no UV.
- *An answer without usable hours is a failed refresh* (`mergeForecast` in `lib/forecast.ts`).
  It needs a known UV from the current hour on, and must know at least as much of the rest of today as the stored forecast; otherwise the stored one stays, with the failure notice and the usual retry, and nothing is written.
  When only later days are short or missing, those days stay as they were, each whole, so one day's hours never come from two forecasts.
  The forecast proxy refuses an answer without hours for the rest of today too (`coversRestOfToday`): it serves its last good copy and stores nothing.
- *An old forecast shows while it covers today at the place,* and says from when it is: offline, after a failed refresh ("..., from Jun 15, 10:30am") and, past 24 hours, while a newer one loads.
  Confidence counts the days since the forecast (or a kept day) was fetched, so a three-day-old forecast's today is "Fair confidence".
  Past its last day, the "No forecast yet" advice shows, now offline too, where the page kept loading forever.
- *The chance of rain is on the hour it covers.*
  Open-Meteo documents `precipitation_probability` as the preceding hour's, and `weather_code` as "Instant for clouds and fog, preceding hour for precipitation"; temperatures, feels-like and cloud cover are instant and stay.
  `hourlyValues` in `packages/core/src/forecast.ts` (item 57) moves them for the app, the calendar feed and the alerts alike.
- The device's forecast cache moved to version 4, so rain stored on the wrong hour is dropped.
- Known limits: the proxy passes on an answer whose later days are short, which the app then fills from its own copy; a first visit has no copy to fill from.
- Tests: `tests/harness/old-forecast.spec.ts` (each case in the browser), `lib/forecast.test.ts`, `lib/cache.test.ts`, `lib/use-forecast.test.ts`, `packages/core/src/hourly-uv.test.ts` and `functions/test/forecast-proxy.test.js`.

### 60. Accounts that cannot be read, are gone or cost too much (ACCT, built)

Findings 7 to 12 of the data and offline audit of 2026-12-24.
A returning person's dashboard gave way to a full-screen error when the account could not be read, a guest's language was lost at sign-up, two guest tabs undid each other's changes, the account page blamed the connection after a deploy, a deleted account stayed on the person's other devices, and an active user read about twice as much from Firestore as [COSTS.md](COSTS.md) said.

**Status:** built 2026-12-24.

- *A dashboard whose account cannot be read stays* (`lib/use-account.ts`), with a notice and Retry above it.
  What is changed there waits in this browser like any change that cannot be saved (item 58) and is made to the account once it answers; an open page keeps asking, at most once a minute after the first tries.
  When even the signed-in code could not load, nothing could keep a change, so the dashboard stays read-only until Retry works.
- *A guest's language* goes into the account a guest plan becomes.
- *Two guest tabs* show each other's changes, so a save from one no longer undoes the other's.
- *The account page after a deploy* reloads to the new version and says so (item 51's `lib/stale-build.ts`), or asks for a reload when it has just done that.
  Everything a deletion needs is loaded before anything is deleted, so a deploy or a lost connection can no longer stop one halfway for want of code.
- *A deleted account leaves the person's other devices* (`clearGoneAccount` in `lib/session.ts`) only when the server says that it is gone: its document is missing in an answer from the server, never from a cache, or Auth answers `USER_NOT_FOUND` for the ended session (`lib/deleted-account.ts`).
  A failed read, an expired or revoked session and a disabled account clear nothing, and a guest's or another account's data is never touched.
  An open tab goes back to setup, and a waiting change never brings the account back.
- *Listeners stay open between views* (`lib/kept-listener.ts`), so a trip from the Dashboard to the Calendar and back reads nothing again, and the estimate is corrected: about 65 reads a day per active user, so Spark's daily reads run out around 750 signed-in users rather than 1,600.
- **First load:** these fixes had brought a guest's first load to 190.3 KB gzip in English, over the 190 KB budget; it is now 187.6 KB, and 193.0 KB in Spanish.
  What only an account needs left it: what follows an account's load (`accountOpened` in `lib/session.ts`) and the morning summary's notice.
  So did what only a plan with activities needs: the briefing's activity window with the rain, heat and burn checks behind it (`packages/core/src/briefing-activities.ts`), and what is scheduled for each activity.
  They load with the activity plan, which a dashboard with activities already waits for; without activities the briefing never uses them.
- Known limits: a device that never opens Solara again keeps its copy of a deleted account; one that cannot reach Auth's server when it learns that the session ended keeps it until an account signs in there.
- Tests: `lib/session.test.ts`, `lib/account-sync.test.ts`, `lib/prefs.firestore.test.ts`, `lib/kept-listener.test.ts`, and in `tests/e2e/signed-in/` `account-load.e2e.ts`, `guest.e2e.ts`, `account-self-service.e2e.ts` and `morning-summary.e2e.ts`.

### 61. A direct answer and a shorter setup (NOW, preview for the owner)

The dashboard should answer "can I go out now, for how long, and what protection do I need?" at first glance.
The design is built in the real app and shown only at unlisted addresses, so the owner can judge it on a phone before it replaces anything.

**Status:** preview built 2026-12-24; waiting for the owner's verdict.

- *How to open it:* `/app/?preview=dashboard` shows the dashboard on a copy of the plan in this browser (or a sample plan), `/app/?preview=setup` starts setup from the beginning, and `/app/?preview=off` goes back.
  Opening one of the first two starts the preview over; the tab then stays in it until it closes.
  Adding `&city=<slug>` to the dashboard address shows another place from the city list, for example `sydney` to see it at night.
- *A direct answer* (`lib/right-now.ts`, `components/preview/RightNow.tsx`) is the first card: the UV, one headline, what protection to use and how long unprotected skin has before a burn.
  It covers low, moderate to high and very high UV, clouds that can clear, the sun down, another day, an hour without a reading and an old forecast, which is named by its hour and never said to be now.
  The rules are the existing ones ([SUNSCREEN.md](SUNSCREEN.md)): protection and shade are judged on the clear sky, the burn time on the forecast UV.
- *Nothing is said twice:* the briefing is folded under the answer without its burn and advice lines, the burn card is gone and the UV card's large number is one plain line.
- *A shorter setup:* place, skin type, dashboard, with no skin type chosen in advance and a button that says what it waits for.
- *Kept apart* (`lib/preview-switch.ts`, `lib/preview/`): the preview has storage of its own in the tab's `sessionStorage`, so it never changes the real plan, and Firebase stays off, so it never opens an account.
  Its parts load on demand; only the switch is part of a guest's first load (188.3 KB gzip in English and 193.8 KB in Spanish, from 187.6 and 193.0).
  It is marked `noindex`, absent from the sitemap and linked nowhere.
- Known limits: there is no sign-in in the preview, and its dashboard address also shows tomorrow to a guest, so that another day can be judged.
- Next: when the owner approves, the new parts replace the old ones and the switch goes away; if not, all of it is removed.
- Tests: `lib/right-now.test.ts`, `lib/preview-switch.test.ts` and `tests/e2e/preview.spec.ts`.

### 62. Text that follows the person's font size (TEXTSIZE, built)

A UX audit found that Solara ignored the font size a person sets in their browser or phone, because its text sizes were written in px, and that the hour chips collided when text was enlarged.

**Status:** built 2026-12-24.

- *Sizes in rem:* every text size and line height, in the app and on the static pages, is in rem.
  `text-13` and its siblings (`app/globals.css`) are named by their px at the default size, where every screen looks as it did.
- *What grows with it:* boxes that hold text, column widths, the hour chips, the calendar's rows, lanes and gutter (`hooks/useTextScale.ts`), and the widths at which layouts change.
  Padding, gaps and icons stay in px, which leaves a phone's width to the words.
- *Enlarged text on a phone* (`tight:`, a screen narrower than 19.9 rem, which no screen from 320 px up is at the default size): pairs and tables stack, rows wrap, shortened lines show in full, and a dialog scrolls as a whole.
- *Phones:* Chrome on Android applies the phone's text size only to a page that asks with `<meta name="text-scale" content="scale">`, which every page now has.
- Known limits: the sun path's two labels stop growing at 12 and 15 px, because the drawing keeps its height; the phone picture on the landing page is an image; Safari on iPhone has its own page zoom but does not pass the system text size to 1rem.
- Tests: `tests/text-size.test.ts` refuses px text sizes, and `tests/harness/large-text.spec.ts` opens the main screens at 200% at 320, 390 and 1280 px and looks for text or controls that overlap, are cut off, break inside a word or scroll sideways.

### 63. Places, high contrast and sun advice made reliable (UXFIX, built)

What a UX audit of the first visit ("can I go out now, for how long, and what protection do I need?") and two reviews of its fixes found.
Setup could show one city's UV under another's name, and a slow answer to "Use my location" or a typed town could replace the place picked after it, in setup, the place menu, Settings and an event's place.
In Windows high contrast nothing showed which day, hour, tab or option was chosen.
An exported event said "Planned for no sunscreen." for a run whose card asks for SPF 50+, and a card offered any start from 4pm above "Fits without sunscreen", which was true at 7pm only.

**Status:** built 2026-12-24 (#214) and 2026-12-25 (the follow-up).

- *Only the last place asked for counts* (`lib/use-lookup.ts`).
  A place and its UV arrive together, so no step shows one place with another's UV; typing or searching again drops what was asked before; and an answer that comes after the plan changed is added to the plan as it is by then.
  Every "Use my location" waits as long for the position and gives the same reasons when there is none (`lib/device-position.ts`).
  A search that takes a while says so on its "Go" button, where it covers nothing, and in Settings its answer arrives whichever tab is open.
- *Without a forecast* the dashboard still gives the advice for a very high UV (`components/ForecastUnavailable.tsx`), and once offline it no longer says that the forecast service is not answering or offers to try again.
- *Forced colors* (`app/globals.css`): a chosen control gets a frame and a chosen tab a bar, drawn over it, so choosing never moves or resizes anything; the calendar's windows, its now line, the vitamin D log's bars and the city pages' bars use system colors.
  The strip's current hour is underlined when its reading is too old to say "Now".
- *The header never moves the page* (`components/AppShell.tsx`): opening or closing one of its menus, or tabbing along it, no longer scrolls what is being read.
  A menu taller than the window (a phone held sideways, 200 percent zoom) scrolls inside itself, where its end was out of reach (the `header-menu` class in `app/globals.css`).
  A new screen's heading takes the focus only when nothing else has it, such as the analytics question (`lib/focus.ts`).
- *A press lands while place suggestions are open* (`components/PlaceSearch.tsx`): the list used to close at the press, and in a short window the pressed button had moved away before its click.
  In the place menu the suggestions now push down what follows and stay until there is an answer; elsewhere they lie over the page.
  The box they are in keeps the most room it has had: "Go" moved as the list got shorter, and a tap on it could remove a saved place.
  For an event's place "Cancel" stands beside "Go", where they no longer cover it, and in older browsers the next event no longer covers them.
  An answer that arrives during a press waits for its click (`lib/press.ts`), as a tap could pick the suggestion that had just come over what was tapped.
- *Calendar events give the card's sunscreen advice* for their own start and skin type (`slotFit` in `packages/core/src/next-slot.ts`): the .ics export, Google Calendar bookings, the prefilled Google Calendar links and the calendar feed.
  Each names the start it is for, as an event can be moved.
  Only a card's suggestion of a better time ("or move it to 6pm–8pm") stays on the card, as the event has its time.
- *Only starts that need no more protection are offered* (`startsLikeSlot`), on the card and in the event: the same sunscreen as often, and the same cover (a shirt, a hat and sunglasses from UV 3, shade too from 8).
  The plan's own UV limit, up to 11 with sunscreen, says nothing about how much protection a start needs.
- *The sunscreen guide* names the clear sky only when its number is the clear sky's, and calls a day low only when it knows every hour from 10am to 4pm, one of which has the day's highest UV; otherwise it gives the rule for any day (`lib/sunscreen-guide.ts`).
- *An imported event at another place* says when it has no forecast, instead of "Loading the forecast…" for as long as the service fails.
- *Long times have room*: in "Best day this week" the UV pill lay over the time on phones, up to 384 px wide in English and 443 px in Spanish, and in Spanish in windows of 1024 to 1163 px, so "Book", and then the pill, move to a line of their own where the time leaves them none.
  In the next-slot card a time too long for one line ("10:30 a.m. – 12:30 p.m.") breaks after its dash instead of running past the card.
- *Spanish:* the texts that were still in English in the app, and articles before the times in calendar events; the lint rule `solara/no-literal-ui-text` now also reads text chosen in code (`busy ? 'Saving' : ...`).
- Known limits, small: at 320 px the profile menu runs past the left edge; in the evening the sunscreen guide still gives midday's UV; after sunset setup's last step still promises today's windows; before sunrise setup in Spanish says that the sun has set.
- Known limit, rare: when the forecast lacks today's midday hours and the device has no earlier copy to fill them from (item 59), the briefing takes the hours it knows for the day.
  It then names their highest UV as the day's peak, and can say that UV stays low and that most people need little protection.
- Left for the owner: a direct "right now" answer and a shorter setup, whose preview is item 61. The 10 and 11 px labels keep that size by default and grow with the person's font size (item 62).
- Not tested: Safari and Firefox, Windows high contrast on a real PC, real screen readers.
- Tests: `tests/e2e/place-lookups.spec.ts`, `tests/e2e/onboarding.spec.ts`, `tests/e2e/offline.spec.ts`, `tests/harness/high-contrast.spec.ts`, `tests/harness/scroll-place.spec.ts`, `tests/harness/calendar-file.spec.ts`, `tests/harness/events.spec.ts`, `tests/harness/uv-gaps.spec.ts`, `tests/harness/dashboard-polish.spec.ts`, `tests/harness/dialogs.spec.ts`, `packages/core/src/next-slot.test.ts`, `lib/device-position.test.ts`, `lib/press.test.ts`, `lib/gcal.test.ts`, `lib/sunscreen-guide.test.ts` and `functions/test/feed-sun.test.js`.

## Decisions

Agents never make owner decisions; they follow the recorded decision or the default.
The steps behind each one are in the [owner checklist](OWNER_CHECKLIST.md).

| # | Decision | State |
| --- | --- | --- |
| D1 | Functions deployment status | Decided 2026-10-23: not deployed until Pro launch |
| D2 | Make the repository public | Done 2026-10-23: public, "Protect main" ruleset with 8 required checks, squash merges only, Dependabot, secret scanning with push protection, CodeQL |
| D3 | Firestore index role for the deploy identity | Done 2026-10-23 |
| D4 | Workload Identity Federation, then delete the service-account key | Open; the key stays as the fallback until done |
| D5 | Forecast licensing | Decided 2026-10-23: Open-Meteo free tier until Pro launches, then the commercial plan (about $29 a month); its key is set with or just before `BILLING_ENABLED`, not after the first subscriber, or the free calendar feed fails in between (REVIEW8 PLAN M1) |
| D6 | Morning alerts | Decided 2026-10-23: Pro-only, relaunch with Pro on one scheduled Function for every time zone |
| D7 | Guest mode | Decided 2026-10-23, shipped in #71 |
| D8 | Operator, contact, jurisdiction, license | Done 2026-10-23 (#46) |
| D9 | Staging project and Stripe test mode | Decided 2026-10-23: set up at Pro launch, before billing work; the staging deploy and preview channels on staging are built (item 34) |
| D10 | Error reporting | Decided 2026-10-23: Sentry; code shipped in #70, waits for the owner's DSN |
| D11 | Bot protection | Decided 2026-10-23: App Check with reCAPTCHA v3; works without code changes, waits for the owner's site key |
| D12 | Local branch and worktree cleanup on the owner's machine | Done by 2026-10-28: only the main clone and the current review worktrees remain |
| Vitamin D log | The next feature after languages | Owner 2026-11-01: build a vitamin D log next (after the Review 10 fixes), [item 48](#48-vitamin-d-log-vitd-built-on-the-device); built on the device only. Defaults, owner may change (2026-11-01): on in production (`VITAMIN_D_LOG=false` turns it off; device-only storage holds no account data), the four skin presets and their factors, sunscreen as UV / 2.5, the 600 IU comparison, each account's log kept on the device and hidden after a sign-out, entries pruned after a year |
| Languages | Which languages to offer | Decided 2026-11-01: build the language setup with English and Spanish (item 46); add Portuguese (Brazil), French and German in that order when each reaches about 5 to 10% of users; no right-to-left languages for now |
| Language pages | How the static pages (landing, privacy, terms, city pages) offer Spanish | Default, owner may change (2026-11-01): their own Spanish addresses (`/es/`, `/es/privacy/`, `/es/terms/`, `/es/uv/<city>/`), built as static pages with `hreflang` links between the two languages, so search engines index each language and the pages keep shipping no framework JavaScript; the app keeps one address and switches at runtime. Built in item 46's second part, with the English version stated to prevail on the legal pages |
| Server language | Which language pushes and the calendar feed use for an account set to Automatic | Decided by the owner 2026-11-01 (item 46): the account's `language` when it is a language (`en`, `es`), else its `deviceLanguage` (the language the app resolved from the device, saved to the account only when it changes, so the last device to open the app wins), else English; Settings and the privacy policy say so. Before this, Automatic gave English pushes |
| Spanish legal text | Which version of the privacy policy and terms counts | Default, owner may change (2026-11-01): the Spanish translations say that the English version prevails if the two differ; a lawyer may want to confirm this for the owner's jurisdiction ([LEGAL_REVIEW.md](LEGAL_REVIEW.md) L5) |
| Lawyer review | When a lawyer reviews the legal questions | Owner 2026-11-01: no lawyer for now; best-judgement default, see [LEGAL_REVIEW.md](LEGAL_REVIEW.md): a lawyer review will not happen for a long while; Solara uses the default recorded for each question, and [LEGAL_REVIEW.md](LEGAL_REVIEW.md) keeps every item a lawyer should eventually look at (what it is, the risk, the default now, when it becomes urgent), grouped by urgency. It replaces the separate lawyer steps (PLAN O5, O16, the lawyer part of O20, checklist A21) |
| Not medical advice | How Solara says its estimates are not medical advice | Owner 2026-11-01: no lawyer for now; best-judgement default, see [LEGAL_REVIEW.md](LEGAL_REVIEW.md) (L1): the terms' "Not medical advice" section, and in the app, wherever health estimates appear (the dashboard footer, setup's skin type step, the sunscreen guide, the vitamin D log, Settings' skin type help, the landing and city page footers), a short "not medical advice" line and the same sentence: "If you have a medical condition, take a medicine that makes you more sensitive to the sun, are pregnant, or are worried about your skin or vitamin D, ask a health professional." (`healthQualifier` in `messages/app.ts`; Spanish in `messages/es/app.ts`). Other features reuse that message rather than writing their own |
| Vitamin D log sync | Whether the vitamin D log syncs to accounts (PLAN C10) | Owner 2026-11-01: no lawyer for now; best-judgement default, see [LEGAL_REVIEW.md](LEGAL_REVIEW.md) (L6): not built for now; the log stays on the device. Sun-exposure and vitamin D entries tied to an account can count as health data (GDPR special-category data needing explicit consent, Washington's My Health My Data Act and similar state laws with separate consent, their own policy and a private right of action, Mexico's sensitive data); keeping the log on the device means Solara holds no health data on a server, so none of those duties arise, while the log keeps working on the device it was written on (with its download, deletion and sign-out rules, item 48). Revisit when a lawyer confirms what sync would need |
| Light sensitivity | How the light-sensitivity setting (PLAN Phase 8 item 3) may work | Owner 2026-11-01: no lawyer for now; best-judgement default, see [LEGAL_REVIEW.md](LEGAL_REVIEW.md) (L7): allowed now, built in a later lane, and designed to store no medical detail: one factor, "I burn more easily than my skin type suggests" (normal, more sensitive, much more sensitive), that shortens burn times; its help text names examples (some medicines, pregnancy, recent skin peels) only as information, never asks which applies, and shows the health qualifier; only the factor is stored, never a reason, so it syncs with the plan like the skin type |
| Blaze | Billing plan | Decided 2026-10-23: stay on Spark until Pro launches, then Blaze with a budget and its kill switch ([COSTS.md](COSTS.md)) |
| Launch stage | How far to promote the free launch on Spark | Default, owner may change (2026-10-28): a quiet free launch on Spark now; move to Blaze with the budget kill switch before any promotion; the switch is the `budgetAlert` Function, so Blaze comes with its deploy on its own (`ENABLE_BUDGET_GUARD`, [item 49](#49-budget-guard-on-its-own-budgetguard-built), built 2026-11-01) switched on and tested in the same sitting (without it Blaze gives budget emails only, corrected 2026-11-01), because on Spark a used-up quota stops the site instead of costing money (REVIEW8 QA H1, SEC M1 and M2; [COSTS.md](COSTS.md#how-many-users-before-blaze-costs-money)) |
| Forecast calls | Paid forecast API budget and cache grid | Default, owner may change (2026-10-27, item 14): 1,500 upstream calls an hour and 20,000 a day for the proxy, the feed and event heads-ups (`FORECAST_UPSTREAM_PER_HOUR`, `FORECAST_UPSTREAM_PER_DAY`), 4 an hour per calendar feed, a 0.02 degree cache grid |
| Budget | Budget and kill switch tiers | Default, owner may change (2026-10-27, item 14): $25 a month; warn at 50%, cost guard at 100% until the next period, detach billing at 300% (on by default, `COST_GUARD_DETACH_BILLING=false` turns it off); the scheduled Pro alerts are never paused by the budget |
| Price | Pro price | Decided 2026-10-24: $2.99 a month or $19.99 a year, 7-day free trial, waitlist until billing launches |
| Tiers | Plans | Decided 2026-10-24: as shipped in #71, below |
| Testing | Where tests run | Decided 2026-10-24: fast checks locally, full suites on GitHub Actions (#74) |
| Trial reuse | Keeping the free trial once per person | Default, owner may change (2026-10-27, item 15): keyed hashes (HMAC, `TRIAL_HISTORY_KEY`) of the sign-in provider's user id, the verified email and the card fingerprint, kept 2 years (TTL) after the trial, also after account deletion; checkout skips the trial for a known identity or email, and the webhook ends a trial at once for a known card |
| Group planning | Whom alerts and estimates plan for | Default, owner may change (2026-10-27, item 15): every estimate, the morning alert included, uses one core `planningFor`: in group mode, the group's most sensitive person |
| Server reads | Stored plans on the server | Default, owner may change (2026-10-27, item 15): the alerts and the calendar feed parse activities and profiles with the app's schemas and skip invalid entries |
| Export | Alert history in the export | Default, owner may change (2026-10-27, item 15): the export includes the last 7 days' alert history (kind, day, status, attempts, devices reached, times, error code) |
| Fair forecast budget | How the paid forecast calls are shared | Default, owner may change (2026-10-28): 20 upstream calls per caller per UTC hour in each budget (`UPSTREAM_SHARE_PER_CALLER`), keyed like the per-address limits, with an IPv6 /48 allowed 4 times the per-address limit and share; place search has its own budget of 200 an hour and 2,000 a day (`PLACE_SEARCH_UPSTREAM_PER_HOUR`, `PLACE_SEARCH_UPSTREAM_PER_DAY`); while a budget or share is spent, the last good forecast up to 12 hours old is served, flagged `stale`, instead of a 503 |
| Record caps | Imported events and scheduled activities per account | Default, owner may change (2026-10-28): 1,000 imported events and 500 scheduled activities, enforced by `firestore.rules` through a key list per collection (`lib/key-index.ts`, REVIEW4 M4) |
| Instance caps | HTTP Functions' `maxInstances` | Default, owner may change (2026-10-27, item 14; 2026-10-28, item 19): 3 for the forecast proxy, 2 for the calendar feed, 1 for the rest (the Stripe webhook, place search and linked calendars included), 16 in all (`INSTANCE_CAPS` in `functions/src/shared/options.ts`) |
| Linked calendars | Caps, refresh and backoff for linked calendars | Default, owner may change (2026-10-28): at most 5 links per account, Pro accounts only (see "Linked calendars plan" below); each refreshed every 6 hours by the third free Cloud Scheduler job (`eventSubscriptionsRefresh`, every 30 minutes, every due link oldest first, up to 3,000 a run, 16 at a time, 90 seconds per link, an ERROR when a link waits 6 hours past its time); a failing link waits 6, 12, 24, then 48 hours and is paused after 7 days; a manual refresh at most once per 10 minutes per link and 20 fetches an hour per account; 10 seconds, 1 MB and 3 redirects per fetch, https on port 443 to public addresses only |
| Linked calendars plan | Who may link calendars | Default, owner may change (2026-10-28): Pro only when `EVENTS_SUBSCRIPTIONS_ENABLED` is on; a Free account cannot link one, and the link of an account that is no longer Pro is paused without a fetch until it is Pro again, so many free Google accounts cannot spend the shared budget (REVIEW8 SEC L3); file imports and Google Calendar and Outlook events stay on Free |
| Linked calendar place lookups | Budget for looking up linked calendars' LOCATION text | Default, owner may change (2026-10-28): a budget of its own, 50 an hour and 300 a day (`EVENT_PLACE_LOOKUPS_PER_HOUR`, `EVENT_PLACE_LOOKUPS_PER_DAY`), 10 an hour per account, separate from place search's, so linked calendars cannot take place search from guests (REVIEW5 M1) |
| Google Calendar events | Scope, refresh and limits for events already in Google Calendar | Default, owner may change (2026-10-28, item 20): `calendar.events.readonly`, plus `calendar.calendarlist.readonly` only to choose calendars, verified separately from Scheduled's scopes; client only with tokens in memory and no refresh tokens (events refresh while Solara is open); the main calendar by default, up to 10 chosen; the next 30 days; only timed, not declined events with a place or a matching activity, at most 200 a refresh, counted in the 1,000-event key list; an event already stored from a file or linked calendar is not added again; disconnect removes the events and revokes the grant; behind `GOOGLE_CALENDAR_EVENTS_ENABLED` as well as the OAuth client ID |
| Event heads-ups | When Pro hears about a high-UV event | Default, owner may change (2026-10-28): a push about 3 hours before an outdoor event whose peak UV at its place reaches 6 (the evening before when that falls in quiet hours, never later than 15 minutes before), on by default for Pro (Settings turns it off), for imported, linked and Google Calendar events alike; at most one push every 3 hours, which covers the later events it names ("Heads-up scope", "Heads-up coverage" and "Heads-up switch" below); event forecasts come from the server's side of the forecast budget with a per-account share, at most 200 a run and 10 per account |
| Heads-up scope | Which events get a heads-up, and how often | Default, owner may change (2026-10-28, item 22): only events that count as an outdoor activity (the event's activity is one of the person's; "No activity" events, such as meetings, get none); the same title starting within 30 minutes counts as one event across files, linked calendars and Google Calendar; at most one heads-up push per account every 3 hours, naming the soonest high-UV event and how many more are coming up; every qualifying event in the window is looked at; the event's name is quoted in the body only, cleaned and cut to 40 characters |
| Heads-up lookups per account | How many event forecasts one account's heads-up may look up per alerts run | Default, owner may change (2026-10-28, item 25): at most 10 (`ALERTS_MAX_EVENT_FORECASTS_PER_ACCOUNT`), its soonest events first, places already looked up in the run free; the run's 200 are handed out one per account per round, the account whose next event starts soonest first (REVIEW6 M1) |
| Heads-up switch | Which switches turn event heads-ups on | Default, owner may change (2026-10-28, item 25): `ALERTS_ENABLED` and any events switch, linked calendars (`EVENTS_SUBSCRIPTIONS_ENABLED`), events from Google Calendar (`GOOGLE_CALENDAR_EVENTS_ENABLED`) or events from Outlook (`OUTLOOK_CALENDAR_EVENTS_ENABLED`, item 23), for every stored event alike (REVIEW6 L1); to stop heads-ups, turn off `ALERTS_ENABLED` or all three (REVIEW8 QA M6) |
| Heads-up coverage | Which later events a heads-up push stands for | Default, owner may change (2026-10-28, item 25): every high-UV outdoor event that could not get a heads-up of its own after the 3-hour gap, counted in "N more"; later events that still can get their own (REVIEW6 L2) |
| Limiter overflow | What the per-address limiter does when full | Default, owner may change (2026-10-28, item 22): past 10,000 live windows, new keys are counted in a 2 MB count-min sketch per limiter instead of being refused |
| Forecast shares by network | IPv4 networks and the browser's part of the forecast budget | Default, owner may change (2026-10-28, item 22): an IPv4 /24 may use 4 caller shares (`IPV4_NETWORK_WEIGHT`), like an IPv6 /48; the browser's part of the budget is now the "Forecast budget sides" row |
| Forecast budget sides | How the browser and the server share the paid forecast calls | Default, owner may change (2026-10-28, item 26): two sides, the browser's forecasts and the server's own work (the calendar feed and event heads-ups), may each spend at most two thirds of the hour and the day (`SIDE_SHARE_OF_UPSTREAM`: 1,000 an hour and 13,333 a day of the defaults), counted on their own counters as well as the shared ones; the total is unchanged and each side keeps at least a third whatever the other does |
| Sun's phase | When the dashboard and setup say the sun is down | Default, owner may change (2026-10-28, item 26): from the place's sunrise and sunset (NOAA's equations, for the place's own date and zone), not from the UV; while the sun is up the reading shows even under UV 0.5 ("0.4 Low now"); "Before sunrise" and "Sun is down" only outside those times; without a place's zone (setup's place search always gives one) the old UV rule applies |
| Daylight slots | Whether a slot may be offered in the dark | Default, owner may change (2026-10-28, item 28): no; every window is cut to the day's daylight at the place (sunrise to sunset on 5-minute steps), in the app, the morning alert and the calendar feed, since UV 0 at night is not a "lower-UV slot"; there is no per-activity "fine in the dark" setting (an activity whose preferred hours are all in the dark is told so); without the place's sun times nothing is cut |
| Today is over | When the briefing turns to tomorrow and the hero steps aside | Default, owner may change (2026-10-28, item 28): at the place's sunset, for both; without a place, once no UV of 0.5 or more is left |
| UV 0 wording | What an index of 0 is called | Default, owner may change (2026-10-28, item 28): "Low", the WHO's category for 0-2, as the scale legend says; it keeps its gray shade |
| UV threshold wording | How copy names the UV 3 and 8 thresholds | Default, owner may change (2026-10-28, item 22): the WHO bands stay on the rounded index; copy that sits beside one-decimal values names the band ("moderate or higher", "low", "very high or extreme") instead of "3 or more" |
| Outlook events | Scope, auth and limits for events already in Outlook | Default, owner may change (2026-10-28, item 23): Microsoft Graph `Calendars.ReadBasic` only (`Calendars.Read` only if the build gate finds that ReadBasic hides titles or locations); a hand-rolled PKCE popup without `offline_access` instead of MSAL.js, tokens in memory only; the `common` authority; up to 10 of the person's own calendars (the default one first, as for Google), the next 30 days, at most 200 events a refresh in the 1,000-event key list; disconnect removes the events and links to Microsoft's consent pages (a public client cannot revoke its own grant); shipped without publisher verification; behind `OUTLOOK_CALENDAR_EVENTS_ENABLED` and `MICROSOFT_CLIENT_ID` |
| Outlook account picker | When Microsoft's account picker shows in the Outlook sign-in | Default, owner may change (2026-10-28): only "Show my Outlook events" sends `prompt=select_account`, so someone with a personal and a work account picks one when connecting; Refresh and "Choose calendars" do not, so Microsoft reuses the account it has signed in (usually without a prompt) and a Refresh cannot silently switch to another account's calendar (REVIEW7 L3) |
| Cloudy days | Whether protection advice relaxes when the forecast clouds lower the UV | Default, owner may change (2026-10-29): no; protection advice (the briefing's tip and low-UV hours, the times to protect, the free daily UV push's "UV reaches 3" test and the Pro UV alert) is judged on the clear-sky UV, as activity plans already are, because clouds may break; the cloudy forecast is still shown as context ("2.2 now, or 5.1 if the sky clears"), and the burn and vitamin D estimates still use the forecast (item 44, REVIEW9 QA M2) |
| Free pushes | What is free once alerts are on | Default, owner may change (2026-10-29, item 40): the daily UV push ("protect from ... to ..." on days the UV reaches 3 under a clear sky, at the morning hour or when quiet hours end) and the sunscreen reapply reminder by push, for every signed-in account; Pro keeps the personalised morning plan, UV alerts and event heads-ups; a reminder is delivered by Cloud Tasks at its time with the `alerts` job as a backstop; at most 40 schedules and 12 reminder pushes per account a UTC day |
| Calendar link helper | Which providers the "Add a calendar from..." helper covers | Default, owner may change (2026-10-28, item 24): Apple iCloud, Google, Outlook.com and Yahoo, computer steps first and phone steps where the provider offers them; it recommends a separate calendar for outdoor plans; Yahoo ships without numbered steps if they cannot be confirmed in a real account |
| Calendar link refusals | Which pasted links the helper holds back | Default, owner may change (2026-10-28): only links that certainly are not calendars (a provider's web page, an HTML or embed link); any other link, such as Outlook's `/OWA/` in capitals or another `yahoo.com` host, goes through with a warning; hosts are matched exactly and case-insensitively, and no secret link is ever echoed or logged (REVIEW7 L5) |
| React Compiler | Whether the web app is built with the React Compiler | Default, owner may change (2026-10-28, item 39): off; it made a guest's first load about 8 KB gzip larger and saved about 1 ms of script per tap at 4x CPU throttling; the react-hooks lint rules still enforce the Rules of React, so `reactCompiler: true` in `next.config.ts` (with `babel-plugin-react-compiler`) turns it back on, with the first-load budget raised to match. This reverses the assessment's CQ-13 fix (#50) |
| First-load budget | The most JavaScript a guest's first load of `/app/` may download | Default, owner may change (2026-11-01, item 52; 193 and 218 KB from item 51, 192 KB from item 46, 186 KB from item 39): 190 KB gzip in English and 196 KB in Spanish, measured on a build with a public configuration shaped like production's (`tests/e2e/budget/first-load.budget.ts`, item 50), where they read 187.82 KB and 193.21 KB after item 52 took Valibot and other code a guest's first screen does not run out of it; they keep 2.2 and 2.8 KB for growth and for how Turbopack splits chunks (about 1.3 KB either way), Spanish a little more since it carries both languages' text of the opening screen, and the test fails if Valibot, Firebase or Google Analytics is part of the first load. New dashboard code that a new guest does not see loads on demand (`components/deferred.tsx`), each translation loads with the part that shows it, and a budget is raised only with a reason |
| Travel | Saved places and the travel prompt | Default, owner may change (2026-11-01, [item 54](#54-place-that-follows-the-phone-travel-built)): 5 saved places (home included) for guests and Free, 12 for Pro; the prompt offers the forecast where the device is when it is more than 50 km from the place shown, only with location permission already granted, on opening and after an hour in the background; "Not now" keeps it quiet for 24 hours within 50 km; any place but home is a visit on this device only, with no expiry; the server's calendar link and notifications use home |
| Burn-time fit (was "Burn-time warning") | What Solara says when a planned activity lasts longer than the burn time without sunscreen | Default, owner may change (2026-11-01, item 56, replacing item 50's warning): every activity card's slot says whether the activity fits unprotected at the highest UV of its slot for the plan's skin type, and if not, what makes it fit, keeping a third of the burn time in hand (it fits only within two thirds of it; SPF 30+ or 50+ and when to reapply, or "too long even with sunscreen: split it, or move it to <the first stretch where it fits>"); the hero, the daily briefing and the morning alert say so only when sunscreen is needed or it is too long. Sunscreen counts as 2.5 times the burn time. The plans are not changed; the alternative is a lower effective UV limit for the skin type |

### Tiers

| | Guest (no sign-in) | Free account | Pro |
| --- | --- | --- | --- |
| Forecast | Today | Today and tomorrow | 10 days |
| Activities | 1 | 3 | 20 |
| Saved places, home included | 5 | 5 | 12 |
| Storage | This device only | Synced | Synced |
| Calendar sync (Google Calendar adding, Scheduled, live feed, .ics export) | - | Yes | Yes |
| Daily UV push, reapply reminders by push (once alerts are on) | - | Yes | Yes (the morning plan in place of the daily UV push) |
| Family profiles, morning alerts | - | - | Yes |

Google Calendar adding and Scheduled stay available on Free accounts by owner decision (2026-10-24); `packages/core/src/tiers.ts` keeps `calendar` on for Free, and that one flag also covers the live feed and the .ics export.
Morning alerts are Pro-only and launch with Pro; the daily UV push and reapply reminders by push are free with any account once alerts are on (item 40).
Upsell moments: "Save your plan, sign in free" when a guest adds a second activity or returns on a later day; "See the next 10 days with Pro" on the forecast tabs; "Get this as a morning alert" on the recommendation card.
No pop-ups on first arrival.
