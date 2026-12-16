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
| `/setup` | Setup overview (fake store, OWNER/MANAGER) | setup-shared |
| `/setup/routes`, `/setup/fares` | Routes + stops, fare matrix | setup-network |
| `/setup/buses`, `/setup/layouts`, `/setup/schedule` | Buses, seat layouts, recurring trip schedule | setup-fleet |
| `/setup/operator`, `/setup/counters`, `/setup/staff`, `/setup/policy` | Operator profile, counters, users, policy | setup-org |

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

### Setup (`fake/setup/`, owner configuration)

The backend has no setup/admin endpoints; master data comes only from `DemoSeeder.java`. Everything under `/setup` reads and writes a **fake store in the browser's localStorage** (keys `tms.setup.v1.<entity>`), seeded with exactly the Demo Paribahan tenant (same ids as DemoSeeder). Changes there do **not** affect selling, tickets or cash, which still use the server. Every setup screen shows the banner "এই সেটআপ এখনো সার্ভারে সেভ হয় না — ডেমো ডেটা". "Reset setup demo data" on `/setup` restores the seed. Store calls are async with ~150 ms latency and throw `SetupError` (an `ApiError` with `code` VALIDATION / NOT_FOUND / DUPLICATE / IN_USE, plus `messageBn` and `field`).

| Screen | Store (`src/api/fake/setup/`) | Fake entity | Stands in for (proposed) |
|--------|------------------------------|-------------|--------------------------|
| `/setup` | `index.ts` `getSetupSummary` | counts | `GET /api/v1/setup/summary` |
| `/setup/operator` | `org.ts` `getOperator`, `updateOperator` | `OperatorProfile` (tenant + NEW phone, address, logo, ticket footer, SMS sender) | `GET/PUT /api/v1/setup/operator` (also feeds `GET /api/v1/me`) |
| `/setup/counters` | `org.ts` `listCounters`, `createCounter`, `updateCounter`, `setCounterActive` | `SetupCounter` (+ NEW nameBn, phone, active) | `GET/POST /api/v1/setup/counters`, `PUT/PATCH .../{id}` (replaces `fake/tenant.ts` counters) |
| `/setup/staff` | `org.ts` `listUsers`, `createUser`, `updateUser`, `setUserActive`, `resetUserPassword` | `StaffUser` (app_user) | `GET/POST /api/v1/setup/users`, `PUT/PATCH .../{id}`, `POST .../{id}/reset-password` |
| `/setup/policy` | `org.ts` `getPolicy`, `updatePolicy` | `SetupPolicy`: refund bands (cancellation_policy), hold 5 min, quota cutoff 120 min, refund approval 1000 tk (tenant), NEW sales-close minutes (0) and cash shortfall tolerance (0) | `GET/PUT /api/v1/setup/policy` |
| `/setup/routes` | `network.ts` `listRoutes`, `getRoute`, `createRoute`, `updateRoute`, `setRouteActive`, `deleteRoute`, `listStopNames` | `SetupRoute` + `SetupRouteStop` (+ NEW nameBn, active) | `GET/POST /api/v1/setup/routes`, `GET/PUT/PATCH/DELETE .../{id}`, `GET /api/v1/setup/stops` |
| `/setup/fares` | `network.ts` `listFares`, `saveFares` | `SetupFare` (fare, poisha) | `GET /api/v1/setup/routes/{id}/fares?busType=`, `PUT .../fares/{busType}` |
| `/setup/layouts` | `fleet.ts` `listLayouts`, `getLayout`, `createLayout`, `updateLayout`, `deleteLayout`, `generateSeats` | `SeatLayout` + `LayoutSeat` (seat_layout, seat; NEW aisleAfterCol) | `GET/POST /api/v1/setup/layouts`, `GET/PUT/DELETE .../{id}` |
| `/setup/buses` | `fleet.ts` `listBuses`, `createBus`, `updateBus`, `setBusActive`, `deleteBus` | `SetupBus` (+ NEW name, active) | `GET/POST /api/v1/setup/buses`, `PUT/PATCH/DELETE .../{id}` |
| `/setup/schedule` | `fleet.ts` `listSchedules`, `createSchedule`, `updateSchedule`, `setScheduleActive`, `deleteSchedule`, `previewTrips` | `TripSchedule` (NEW table), `GeneratedTripPreview` | `GET/POST /api/v1/setup/schedules`, `PUT/PATCH/DELETE .../{id}`, `GET .../preview?from=&days=` (+ a trip generator job) |

Seed: operator Demo Paribahan / ডেমো পরিবহন, prefix DP; counters Dhaka (Sayedabad) and Cumilla; 5 users (owner, manager, 2 countermen, supervisor); route Dhaka → Cumilla → Feni → Chattogram (0/120/210/330 min); NON_AC fares 1-2 350, 1-3 450, 1-4 600, 2-3 200, 2-4 400, 3-4 250 taka; layout "2+2 Non-AC 40" (A1–J4); 2 buses DHAKA METRO-BA 11-0001/0002; daily schedules 07:00 bus 1, 14:00 bus 2, 22:00 bus 1 (DemoSeeder's "tomorrow" trips); refund ≥24h 90%, ≥2h 50%, else 0%.

Setup code: `src/features/setup-shared/` (overview page + UI kit: `SetupPage`, `DataTable`, fields, `Modal`/`ConfirmDialog`, `useSetupMutation`), `setup-network/`, `setup-fleet/`, `setup-org/`.

Setup open questions:
- MANAGER currently has the same full access to `/setup` as OWNER. Should MANAGER be read-only (or limited to some sections)?
- Drivers / supervisors / helpers (the `staff` table: name, phone, licence) are not in Setup yet; should crew be managed here and assigned per schedule or per trip?
- Changing a seat layout or route stops after tickets are sold: refuse, or version them?
- Sales close and cash shortfall tolerance do not exist in the backend yet (sales close today = when the bus leaves the boarding stop; no tolerance).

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
