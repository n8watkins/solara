# Dependency Risk Record

_Last reviewed: 2026-12-24_

## Current result

Both the app and Functions report zero advisories, development dependencies included (`npm audit`, checked 2026-12-24).

The advisories this record used to list are gone because their parents moved to fixed versions: `tar`, `@opentelemetry/core` and the `uuid` under `gaxios` with `firebase-tools` 16, and `glob` in the app with `@sentry/nextjs` 11.29.

## Overrides

Each of these overrides stays only while a parent still asks for a vulnerable version (checked 2026-12-24):

| Package | Where | Override | Still needed because |
| --- | --- | --- | --- |
| `@grpc/grpc-js` | App | `^1.14.6` | `@firebase/firestore` 4.19.0 (`firebase` 13.1.0) asks for `~1.9.0`; 4.21.0 (`firebase` 13.5.1) asks for `~1.14.7`. |
| `minimatch` from 9.0.0 to below 11.0.1 | App | `^11.0.3` | ESLint 10 and typescript-eslint ask for `^10.2`. |
| `postcss` | App | `^8.5.32` | Next.js 16.4.6 pins 8.5.23. |
| `uuid` | Functions | `^11.1.1` | `cloudevents`, through `@google-cloud/functions-framework`, asks for `^8.3.2`. |
| `glob` | Functions | `^14.0.7` | `rimraf`, `archiver-utils` and `exegesis` ask for `^10`. |
| `minimatch` under `readdir-glob` | Functions | `^11.0.3` | `readdir-glob` asks for `^5.1.0`. |

The app's `eslint` overrides only settle the ESLint plugins' peer ranges; they are not about advisories.

## CI policy

CI blocks on `npm audit --omit=dev --audit-level=high` for both packages, so any high or critical advisory in shipped code stops deployment.
CI also runs the full audit, including development dependencies, as a non-blocking step so new tooling advisories stay visible in every run.

## Required review

Re-run both audits before each production release and before enabling Firebase Functions or Stripe.
Remove the app's `@grpc/grpc-js` override once the app is on `firebase` 13.5.1 or newer.
Raise `valibot` in `package.json`, `packages/core/package.json` and `functions/package.json` together: `scripts/build-core.mjs` stops the build when the last two differ, so a Dependabot pull request that raises only one of them always fails.
Revisit this record when either audit reports something new.
