# MVP Demo Slice: Design

Date: 2026-12-16. Status: approved; revision 2 (counter client changed to a React web app,
see "Revision 2" below) draft for approval.

> **Revision 2 (2026-12-16).** The backend core (build steps 1-3 and the cash closing
> backend) is built and merged. The user changed the counter client: counter staff use a
> **web app on a PC at each counter, printing to a USB thermal printer through the
> browser's print dialog** **(user)**, built as a **separate React app** **(user)**. The
> native Android app moves to later. This overrides the context file's "no PWA" rule for
> this slice on purpose **(user)**. Sections below are updated; where old text mentions
> Android, Bluetooth or a bitmap ticket, the Revision 2 text wins.
Source context: `bus-fleet-ticketing-context.md` (rev 2). Where this document is silent,
that file's constraints (section 6) and domain model (section 7) apply.

## 1. Intent and why

There is no pilot operator yet. The first build has two jobs:

1. **Win a pilot operator.** The buyer is the bus owner, not the counterman. The demo must
   show the owner what they cannot see today: live sales, occupancy and cash mismatches per
   counter, on their phone, in Bangla.
2. **Be a prop for the field interviews** (context file section 4), so operators react to
   something real instead of a description.

Credibility beats breadth. One seat sale that never double-books, prints a real ticket on a
cheap Bluetooth printer, sends an SMS and appears on the owner's phone within seconds is
worth more than many half-built screens.

## 2. Goals

The demo script that must work end to end:

1. A counterman logs into the counter web app on the counter PC, picks today's trip, picks a
   boarding and dropping stop, sees the seat map for that segment.
2. Holds a seat, enters passenger name and phone, sells it. An 80mm thermal ticket prints in
   Bangla on the USB printer. The passenger gets a Bangla SMS.
3. A second counter (second PC or browser) tries the same seat on an overlapping segment and is
   refused; a non-overlapping segment on the same seat succeeds.
4. The counterman cancels a ticket; the refund amount follows the tenant's cancellation
   policy and is recorded as its own record.
5. A counterman prints the departure sheet for a trip and hands it to the supervisor.
6. At shift end the counterman enters counted cash; the system shows expected vs actual and
   the difference.
7. Throughout, the owner's phone (a web link) shows today's sales by counter, occupancy by
   trip, cash position and mismatches, updating within a few seconds without reload.

Also a goal: an automated concurrency test that fires many parallel sales at the same seat
and segment and proves exactly one succeeds.

## 3. Non-goals (this slice)

Built later, but the data model must not block them:
- Offline selling, counter quotas, sync (CounterQuota table may exist but is unused)
- Agents and commissions
- Refund approval workflow (policy-based refund amount IS in scope; approval is not)
- Document expiry register and alerts
- Trip expenses, profit per trip
- Tenant self-signup and setup screens (the demo tenant comes from seed data)
- Billing, Redis caching, QR boarding, load testing at Eid scale

Out entirely (per context file): GPS, parcel, online payments, marketplace API, HR.

## 4. Anti-goals

The demo fails even if it "works" when:
- A seat is ever allocated twice on overlapping segments, under any timing.
- Selling a ticket is slower than the paper or current software it replaces. Target: under
  20 seconds from trip selection to printed ticket for a practised user. (My call.)
- The owner screen needs a reload or a laptop to be useful.
- Bangla text prints as boxes or question marks.
- It looks and behaves like a copy of Jatri/Shohoz counter software with nothing more for
  the owner.

## 5. Approaches considered

**Counter client**
1. Native Android app with real Bluetooth thermal printing. **Chosen.** This is what
   operators will judge (slow POS is a known failure, F8) and printing in front of an owner
   persuades. Cost: two codebases from day one.
2. Web counter screen with browser printing. Fastest, but thrown away later (section 6 of
   the context file rules out a PWA) and indistinguishable from competitors.
3. Backend plus owner dashboard only, counter sales simulated. Leaves the hardest part
   unproven and gives counter staff nothing to try.

**Counter client, Revision 2** (user changed the decision above)
1. Server-rendered counter pages inside the Spring Boot app (Thymeleaf + htmx), shared with
   the owner dashboard. One codebase, but less interactive.
2. **Separate React app in `web/`** calling the existing JSON API. **Chosen (user).** Richer
   interaction for the counter screen; a second language and build; login tokens live in
   the browser.

**Repository and owner dashboard**
1. One repository: `backend/` (Spring Boot, also serves the owner dashboard as
   server-rendered mobile web) and `android/` (Kotlin counter app). **Chosen.** Two
   codebases, one server, owners just open a link.
2. Owner dashboard inside the Android app. One app, but owners must sideload an APK and
   iPhone owners are excluded.
3. Separate React SPA for the dashboard. A third codebase for a read-only screen.

## 6. Decisions

Marked **(user)** where the user decided; everything else is my call and can be changed.

### Repository layout
```
TMS/
  backend/      Spring Boot app: REST API for Android + owner dashboard web pages
  android/      Kotlin counter app
  docs/         specs, plans
  docker-compose.yml   PostgreSQL for local dev
```
One repo **(user)**. Each part has its own Gradle build; no shared build between them.

### Backend
- Java 25 (LTS), Spring Boot 4.x (current stable; 4.2.0 when planned), Gradle (Kotlin DSL),
  PostgreSQL 16, Flyway migrations. Data access with Spring `JdbcClient` and plain SQL (no
  JPA), so RLS settings, the exclusion constraint and locking stay explicit.
- Modular monolith, packages by module: `tenant`, `identity`, `masterdata` (buses, layouts,
  routes, stops, fares, counters, staff), `trip`, `booking` (seat allocation, tickets,
  cancellation, refunds), `cash`, `sms`, `audit`, `dashboard`.
- Redis: not used in this slice. Seat maps are read from PostgreSQL. Added when caching is
  needed.

### Multi-tenancy (from context file, restated because it is easy to get wrong)
- `tenant_id` on every table. The app connects as a role that is NOT the table owner and
  does NOT bypass RLS. Every request opens a transaction and runs
  `SET LOCAL app.tenant_id = '<id>'`; RLS policies filter on it. The application also filters
  by tenant. A test proves tenant A cannot read tenant B's rows even if the app filter is
  removed.
- The seed creates two tenants (the demo operator and a second one) so isolation is real.

### Seat inventory
Exactly as context file section 6: `seat_allocation` with half-open `[from_seq, to_seq)`,
statuses HELD, SOLD, CANCELLED, EXPIRED, exclusion constraint with btree_gist on
`(trip_id, seat_no, int4range(from_seq, to_seq))` where status in (HELD, SOLD).
- A hold expires after a tenant setting (default 5 minutes). A scheduled job marks expired
  holds EXPIRED every 30 seconds. In addition, every hold or sell on a seat first marks that
  trip and seat's HELD rows past `expires_at` as EXPIRED in the same transaction, so a stale
  hold never blocks a sale while waiting for the job. The seat map shows such rows as free.
- Selling converts the counterman's own HELD row to SOLD in place; a sale without a prior
  hold inserts a SOLD row directly.
- An exclusion-constraint violation is returned to the app as "seat taken" (HTTP 409), not
  as a server error.
- Tenant setting "segment resale off" forces every allocation to cover the full route.

### Cancellation and refund (reduced)
- Per-tenant `cancellation_policy` bands as in the context file; seed: more than 24h 90%,
  2-24h 50%, under 2h 0%.
- Cancelling sets the allocation to CANCELLED and creates a `refund` row with the computed
  amount, status PAID, paid by the cancelling counter. No approval step in this slice.
- Only a counter user of the same tenant can cancel; the ticket row is never edited.

### Stop times
- Each RouteStop has `minutes_from_origin` (0 at the origin). A passenger's departure time
  = trip departure + boarding stop's minutes. This drives three rules:
  - a counter can sell a segment until the boarding stop's departure time (so Cumilla can
    still sell Cumilla -> Feni after the bus has left Dhaka);
  - the refund band is chosen by time left before the boarding stop's departure;
  - the departure sheet can be printed at any time and shows a print timestamp.

### Cash closing (shift-based)
- A closing covers everything since that counter's previous closing, not a calendar day.
  This handles night shifts and sales after an earlier closing without reopening anything.
- Expected cash = fares of tickets sold by that counter minus refunds paid by that counter,
  in the period since its last closing.
- Any counter of the tenant may cancel any ticket of that tenant; the refund is paid from,
  and counted against, the cancelling counter. Expected cash may go negative; that is shown,
  not blocked.
- The closing stores period start/end, expected, actual, difference, and is immutable (a
  correction is a new closing row that supersedes it, both kept).
- Dashboard "today" means sale time today in Asia/Dhaka, regardless of trip date. Cash
  position shows each counter's open (unclosed) expected cash plus today's closings.

### Departure sheet
- Printed by a counterman from the app (the supervisor does not log in in this slice).
- Contents: trip, route, departure time, bus registration, driver and supervisor names;
  one line per sold seat with seat no, passenger name, phone, boarding and dropping stop,
  selling counter; totals by counter and number of empty seat-segments; signature line for
  the supervisor; print timestamp.

### Web app (Revision 2)
```
TMS/
  backend/   Spring Boot: REST API only
  web/       React web app: counter screens and (Plan 3) owner dashboard
  android/   later
```
- React + TypeScript, built with Vite; npm. Node 26 is installed on the dev PC.
- Routing: React Router. Server data: TanStack Query (the seat map polls every 5 seconds
  while open and refetches after every action). Forms are plain controlled inputs.
- Styling: Tailwind CSS. Desktop-first for counter screens (a PC with keyboard and mouse);
  the owner dashboard pages later are phone-first.
- Bangla first, English toggle: a small typed dictionary per language, no i18n library.
  Bangla font: Noto Sans Bengali, bundled with the app (works offline on the counter PC and
  prints correctly). Dates and times shown in Asia/Dhaka; money shown in taka from poisha.
- **One app for every role.** After login the app shows the screens for the user's role:
  counterman gets the counter screens; owner and manager get the dashboard (Plan 3). So the
  owner dashboard is also React now, not Thymeleaf (my call: one frontend, not two).
- Counter screens (Plan 2): login; today's trips at my counter; pick boarding and dropping
  stop; seat map for that segment (free / held by me / held / sold); hold a seat; passenger
  name and phone; sell; ticket print page opens. Also: find ticket by number, reprint,
  cancel with refund shown before confirming, departure sheet, cash position and close
  shift. Keyboard friendly: the passenger form and sell need no mouse.
- Errors from the API (`{code, message}`) are shown as clear messages in the current
  language, mapped by `code` (e.g. SEAT_TAKEN refreshes the seat map and says so).
- **Auth:** uses the existing JWT login. The access token is kept in memory; the refresh
  token in `localStorage` so a page reload keeps the counterman logged in. When a request
  gets 401, the app refreshes once and retries; if that fails it returns to login.
  (My call, MVP trade-off: a script injected into the page could read the refresh token.
  Moving it to an httpOnly cookie is a later hardening step.)
- **Small backend additions for the web app** (part of Plan 2, same rules as Plan 1): a
  refund quote endpoint so the cancel screen shows the refund before confirming; a "who am
  I" endpoint (user, role, counter, operator name) for page reloads; and whatever the ticket
  print view needs that the ticket response lacks (operator name, bus, stop names and
  departure time). Exact shapes are left to the plan.
- **Dev:** Vite dev server on port 5173 with a proxy for `/api` to `localhost:8080`, so no
  CORS setup is needed. **Hosting later:** the built files are served by the reverse proxy
  on the demo VM next to the API, same origin.

### Printing (Revision 2)
- The counter PC has a USB thermal receipt printer installed with its Windows driver
  **(user)**. Printing uses the browser's normal print dialog **(user)**.
- After a sale (and on reprint) the app opens a print view of the ticket sized for an 80mm
  roll (`@page` size 80mm, CSS for print) and calls `window.print()`. Bangla is ordinary
  text in the bundled font, so the printer needs no Bangla font. 58mm is a CSS variant to
  add when a printer needs it. (80mm is my call: the common width for PC receipt printers.)
- The departure sheet prints on A4 from its own print view (a laser printer or "print to
  PDF"); a roll version can come later.
- Optional for the demo PC: starting Chrome with `--kiosk-printing` skips the dialog. This
  is a setup note in the README, not something the app depends on.
- No printer is on hand yet: layout is checked with the browser's print preview and
  "Save as PDF" at 80mm width; checking on a real printer is a final manual step.

### Identity and auth
- Users belong to one tenant, one role: owner, manager, counterman, supervisor (agent role
  exists in the enum, unused).
- Login by phone number and password.
- Android app: token-based (short-lived access token plus refresh token).
- Owner dashboard: session cookie login in the browser. **Revision 2:** replaced: the
  React web app uses the same token login for every role.
- Counterman users are bound to one counter.

### Owner dashboard
- **Revision 2:** built as pages of the React web app (Plan 3), not Thymeleaf; live updates
  still through Server-Sent Events, read with a fetch-based SSE client so the access token
  can go in the Authorization header.
- (Original:) Server-rendered pages (Thymeleaf) with htmx; live updates through Server-Sent Events
  pushed when a sale, cancel or closing happens. Phone-first layout, no charts library
  needed for this slice: numbers and simple bars.
- Shows for today: total sales (count, taka), sales by counter, occupancy by trip, cash
  position (expected vs closed), mismatches highlighted.
- Bangla by default, English toggle. Bangla numerals as a per-user setting.
- Read-only.

### Android counter app
**Revision 2: moved to after the web app.** Kept below for when it is built.
- Kotlin, Jetpack Compose, minSdk 24, tested on a low-end phone (2-3 GB RAM).
- Screens: login, trip list (today), segment pick, seat map, passenger form and sell,
  ticket reprint, cancel, departure sheet, cash closing.
- Seat map refreshes by polling every 5 seconds while open and after every action.
- Bangla and English UI.
- Online only in this slice. Network errors show a clear message; no local queue.
- Ships as a sideloaded APK for the demo.

### Printing (original, for the later Android app)
- 58mm Bluetooth Classic (SPP) printers speaking ESC/POS.
- **Tickets and departure sheets are rendered to a bitmap on the phone (with a bundled
  Bangla font) and sent as an ESC/POS raster image**, because cheap printers have no Bangla
  font. This works with any ESC/POS printer, so the model does not matter.
- Printer is paired in Android settings; the app remembers the chosen printer.

### SMS
- `SmsGateway` interface. In this slice only a fake implementation **(user)**: it logs the
  message and shows it in a "sent SMS" list on the owner dashboard, so the demo can still
  show what the passenger receives. A real Bangladeshi gateway adapter comes later, once an
  account exists. Provider set by configuration.
- Every SMS writes `sms_log` with tenant, phone, status, cost.
- SMS is sent after the sale commits; a failed SMS never fails the sale.

### Money, time, audit
As the context file: BIGINT poisha, UTC stored and Asia/Dhaka displayed, append-only
`audit_log` (insert granted, update/delete revoked) written for every sale, cancel, refund
and cash closing.

### Seed data (the demo operator)
A fictional operator with 2 counters (Dhaka Sayedabad, Cumilla), 1 route Dhaka -> Cumilla
-> Feni -> Chattogram with non-AC fares per segment, 2 buses (40-seat non-AC 2+2 layout),
users: 1 owner, 1 manager, 2 countermen, 1 supervisor. Names and fares are invented and
look plausible. Seed data is NOT a Flyway migration; it is loaded by a separate command.

### Demo reset
- A `reset-demo` admin command (run on the server, not exposed over HTTP) deletes the demo
  tenant's rows and reloads the seed. It runs as the database owner role, not the app role,
  so the audit append-only grants on the app role stay intact. It refuses to run unless the
  target tenant is flagged `is_demo`.
- Trips are generated relative to the reset time: departures roughly 1h, 4h, 8h and 30h
  ahead, so all three refund bands can be shown, plus a few at normal schedule times today
  and tomorrow. No recurring trip schedule table in this slice; reset before each demo.

### Printing without hardware
No printer or phones are on hand yet **(user)**. The printing code sits behind a
`TicketPrinter` interface with two implementations: a preview printer that shows the exact
58mm bitmap on screen, and the Bluetooth ESC/POS printer. All ticket and sheet layout work
is done against the preview, on the Android emulator. The Bluetooth implementation is
written early but verified only once a printer is bought; that verification is a separate,
final step in the plan. Recommendation: buy one common 58mm Bluetooth printer and one
low-end Android phone before the demo.

### Hosting
For now everything runs on the developer's PC: Docker Compose for PostgreSQL, the backend
run locally, the Android emulator pointing at it. Later, for the demo: one small Linux VM
with Docker Compose and HTTPS via a reverse proxy, reachable over mobile data. The build
should include the Compose file and config for that, but renting it is not part of this
slice.

## 7. Testing

- Backend: unit tests for fare, refund and cash calculations; integration tests against a
  real PostgreSQL (Testcontainers) for the exclusion constraint, segment overlap rules,
  hold expiry, RLS isolation and the audit grants.
- Concurrency test: N parallel sell requests on one seat and overlapping segment; exactly
  one SOLD.
- Web app (Revision 2): Vitest + React Testing Library for components and logic (error
  mapping, money and time formatting, seat-map states, auth refresh-and-retry), with the
  API mocked by Mock Service Worker. Playwright end-to-end tests run the main demo script
  (login, sell, ticket print view, cancel, cash close) against the real backend with demo
  data reset first. Printing is checked by hand on a real printer.
- (Original:) Android: unit tests for ticket bitmap layout logic and API error mapping; printing is
  verified by hand on a real printer.

## 8. Constraints and build order

- No deadline **(user)**. Quality over speed; still build in this order so each step is
  demonstrable on its own:
  1. Backend foundation: tenancy with RLS, identity, master data, seed and reset.
  2. Seat booking: holds, sales, segments, exclusion constraint, concurrency test.
  3. Cancellation with policy refunds.
  4. Android app: login, trips, seat map, sell, cancel, against the backend.
  5. Ticket and departure-sheet rendering with the preview printer.
  6. Owner dashboard with live updates and the fake SMS list.
  7. Cash closing (backend, app screen, dashboard).
  8. Bluetooth printing verified on a real printer (when bought).
- **Revision 2 build order:** steps 1-3 and the cash closing backend are done (Plan 1).
  Next: Plan 2, the counter web app (login, trips, seat map, sell, ticket print, cancel,
  departure sheet, cash close). Then Plan 3, the owner dashboard in the same web app with
  live updates (SSE endpoint added to the backend) and the fake SMS list. Then printing
  checked on a real USB printer. The Android app comes after the demo works.
- No paid accounts or hardware are assumed.

## 9. Left to the builder

- Exact library choices inside the decisions above (Bluetooth library vs raw SPP socket,
  HTTP client, DI framework).
- Table and API naming, package internals.
- Ticket number format (must be unique per tenant and short enough to read over the phone).
- The SMS provider and the VM provider (later).
- Visual design of screens within "phone-first, Bangla-first, fast for the counterman".
