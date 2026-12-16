# Web prototype notes

Clickable prototype of the counter web app and owner dashboard (design: `docs/superpowers/specs/2026-12-16-mvp-demo-slice-design.md`, "Revision 2"). Runs against the real backend; only what the backend lacks is faked, all in `src/api/fake/`.

## How to run

```sh
docker compose up -d                                   # repo root: PostgreSQL on 5432
cd backend
export JAVA_HOME="/c/Program Files/Eclipse Adoptium/jdk-25.0.5.10002-hotspot"; export PATH="$JAVA_HOME/bin:$PATH"
./gradlew bootRun --args='--spring.profiles.active=dev,reset-demo'   # fresh demo data (exits by itself)
./gradlew bootRun --args='--spring.profiles.active=dev'              # API on :8080
cd ../web
npm install
npm run dev                                            # http://localhost:5173 (proxy /api -> :8080)
npm run build                                          # typecheck + production build
```

Logins (password `demo1234`): owner `01700000001`, manager `01700000002`, counterman Dhaka `01700000003`, counterman Cumilla `01700000004`.

## Structure (shared foundation)

- `src/routes.ts`: every route path (`paths`) and URL builders (`to.*`). Features link to each other only through these.
- `src/router.tsx`: central router; mounts each feature's `routes.tsx`. Counter routes require COUNTERMAN, `/dashboard` requires OWNER or MANAGER.
- `src/api/types.ts`: TypeScript mirror of every backend request/response. `src/api/endpoints.ts`: one typed function per endpoint plus shared query keys `qk`. `src/api/client.ts`: fetch wrapper (memory access token, refresh token in localStorage, refresh once on 401 and retry, else back to login). `src/api/errors.ts`: `ApiError` with `code`.
- `src/api/format.ts` + `src/i18n/useFormat.ts`: poisha to taka, Asia/Dhaka date/time, Bangla digits, `todayDhaka()`, `takaToPoisha()` for input.
- `src/i18n/`: `I18nProvider` (bn/en, Bangla-digit toggle, persisted), `defineStrings`/`useStrings` (typed per-language dictionaries), `common.ts` (shared strings and error messages by code), `useErrorMessage()`.
- `src/auth/`: `AuthProvider` (`useAuth`, `useUser`, `useSessionInfo` for operator/counter names), route guards.
- `src/components/`: `AppShell` (header + nav), `DemoBadge` (marker for faked data), `ErrorText`, `Placeholder`.
- `src/features/<selling|tickets|cash|dashboard>/`: each owns `routes.tsx`, `strings.ts`, `pages/`, and its fakes in `src/api/fake/<feature>.ts`.

## Screens

| Path | Screen | Feature |
|------|--------|---------|
| `/login` | Login | shared |
| `/counter` | Today's trips | selling |
| `/counter/trips/:tripId?from=&to=` | Trip: stops, seat map, hold, sell | selling |
| `/counter/tickets?no=` | Find ticket, reprint, cancel | tickets |
| `/counter/tickets/:ticketId/print?auto=1` | 80mm ticket print view | tickets |
| `/counter/trips/:tripId/departure-sheet` | A4 departure sheet | tickets |
| `/counter/cash` | Cash position, close shift, closings | cash |
| `/dashboard` | Owner dashboard | dashboard |

## Fakes (all in `src/api/fake/`)

### Shared (`fake/tenant.ts`)
- Operator name (header, print views). Stands in for `GET /api/v1/me` (proposed). Login/refresh return `tenantId` only.
- Counter list with names (bn/en) and stop names. Stands in for `GET /api/v1/counters` (proposed). Needed for the counter's default boarding stop, Bangla counter names, and naming closings on the dashboard.
- Not faked: "who am I" after a reload. The refresh response already includes the user, so the app refreshes on start.

### Selling
- (to fill)

### Tickets
- (to fill)

### Cash
- (to fill)

### Dashboard
- (to fill)

## Backend gaps and awkward spots

- No operator (tenant) name and no counter name in the login/refresh response; the header needs both. A `GET /api/v1/me` would fix it.
- No counters endpoint: the owner must already know counter ids to call `GET /api/v1/cash/position?counterId=`, and `CashClosing` has only `counterId` (no name).
- `GET /api/v1/cash/position` returns `periodStart: 1970-01-01T00:00:00Z` for a counter that has never closed. It should probably be the start of the first sale or of the day.
- `GET /api/v1/cash/position` without `counterId` returns 400 VALIDATION for owner/manager; there is no "all counters" variant.
- (feature agents: add more below)

## Open questions for the user

- (to fill)

## Feature notes

Each feature agent wrote its screens, fakes, backend gaps and open questions here:
- [Selling](src/features/selling/NOTES.md)
- [Tickets](src/features/tickets/NOTES.md)
- [Cash](src/features/cash/NOTES.md)
- [Dashboard](src/features/dashboard/NOTES.md)
