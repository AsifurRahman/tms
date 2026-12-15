# Backend Core Implementation Plan (Plan 1 of 3)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tested Spring Boot backend that sells, holds and cancels seats with segment
rules that can never double-book, computes policy refunds and shift cash closings, and
serves the REST API the Android counter app (Plan 2) will use.

**Architecture:** Modular monolith in `backend/`, packages by module. PostgreSQL is the
source of truth: tenant isolation by row-level security set per transaction, seat
integrity by an exclusion constraint. Plain SQL through `JdbcClient`. The owner dashboard
(Plan 3) and the Android app (Plan 2) come after and build on the API and the domain
events defined here.

**Tech Stack:** Java 25 (LTS), Spring Boot 4.2 (web, security, oauth2-resource-server, jdbc,
flyway, validation, actuator), PostgreSQL 16, Flyway, Testcontainers, JUnit 5, AssertJ.

**Spec:** `docs/superpowers/specs/2026-12-16-mvp-demo-slice-design.md` (with
`bus-fleet-ticketing-context.md` sections 6 and 7). Read both before starting any task.

**Plans 2 and 3** (Android counter app; owner dashboard with live updates and SMS list)
are written after this plan is done, against the real API.

## Global Constraints

- Every table has `tenant_id uuid not null` (the `tenant` table itself uses `id`). RLS
  enabled on every table with policy
  `tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid`.
- Every task that adds a table also adds it to `DemoSeeder.reset`'s delete list (children
  first) and, if the table needs seed rows, to the seeder.
- Integration tests from Task 4 on start each test with `demoSeeder.resetAll(clock.instant())`
  on the owner connection; the clock is fixed at `2026-12-16T04:00:00Z` (10:00 Dhaka)
  unless the test says otherwise. Scheduling of `HoldSweeper` is off in tests
  (`tms.sweeper.enabled=false`).
- Two DB roles: `tms_owner` owns the schema and runs Flyway and `reset-demo`;
  `tms_app` is the runtime role, NOT superuser, NOT BYPASSRLS, NOT table owner.
  Tests must connect as these roles, never as the container superuser.
- Every DB access by the app happens inside a transaction whose first statement is
  `select set_config('app.tenant_id', ?, true)`. The app also filters by tenant in SQL.
- Money: `bigint` poisha in DB, `long` in Java, field names end in `Poisha`. Never
  floating point.
- Time: `timestamptz` in DB, `Instant` in Java; Asia/Dhaka only for "today" and display.
  All "now" comes from the injected `java.time.Clock` bean, never `now()` in SQL or
  `Instant.now()` in Java.
- `audit_log`: `tms_app` has INSERT and SELECT only.
- API base path `/api/v1`. Errors are JSON `{"code": "...", "message": "..."}`.
- Error codes (exact): `SEAT_TAKEN` 409, `HOLD_NOT_YOURS` 409, `HOLD_NOT_ACTIVE` 409,
  `SALES_CLOSED` 409, `TRIP_DEPARTED` 409, `ALREADY_CANCELLED` 409,
  `ALREADY_CORRECTED` 409, `INVALID_SEGMENT` 400,
  `VALIDATION` 400, `NOT_FOUND` 404, `FORBIDDEN` 403, `UNAUTHORIZED` 401.
- Hold lifetime: tenant setting `hold_minutes`, default 5. Sweeper every 30 seconds.
- Refund bands (seed): >= 24h before boarding 90%, >= 2h and < 24h 50%, < 2h 0%. Band
  lower bound inclusive. Refund = floor(fare * percent / 100) rounded DOWN to whole taka.
- Root package `com.busfleet.tms`. Gradle commands below are run from `backend/` in Git
  Bash (`./gradlew`); in PowerShell use `.\gradlew.bat`.

## Review Focus

1. A hold past `expires_at` that the sweeper has not yet expired must not block a new
   hold or sale on that seat (Task 7, `staleHoldDoesNotBlockNewHold`).
2. Selling with a hold made by another user must be refused, not silently taken over
   (Task 8, `sellWithAnotherUsersHoldIsRefused`).
3. Passenger phone typed as `+8801712345678`, `8801712345678` or `01712345678` must all
   be stored as `01712345678`; anything else is `VALIDATION` (Task 8,
   `passengerPhoneIsNormalised`).
4. Cancelling at exactly 24h or exactly 2h before boarding gets the higher band (90% and
   50%) (Task 10, `bandBoundariesAreInclusiveOfLowerBound`).
5. A sale at the exact instant of a cash closing is counted in exactly one period:
   periods are half-open `(period_start, period_end]` (Task 12,
   `saleAtClosingInstantCountedOnce`).

---

### Task 0: Workstation prerequisites

No code. The PC has Docker installed but the daemon was not running, and no JDK.

- [ ] **Step 1: Install JDK 25**

Run (PowerShell): `winget install --id EclipseAdoptium.Temurin.25.JDK -e --source winget`
Then open a new terminal. Run: `java -version`
Expected: `openjdk version "25.` ...

- [ ] **Step 2: Start Docker Desktop and verify**

Start Docker Desktop from the Start menu. Run: `docker info --format '{{.ServerVersion}}'`
Expected: a version number, no "failed to connect" error.

---

### Task 1: Backend scaffold, local database, test harness

**Files:**
- Create: `backend/` (generated project), `backend/src/main/resources/application.yml`,
  `backend/src/main/resources/application-dev.yml`
- Create: `docker-compose.yml` (repo root), `backend/docker/postgres-init/01-roles.sql`
- Create: `backend/src/main/java/com/busfleet/tms/common/ClockConfig.java`
- Test: `backend/src/test/java/com/busfleet/tms/support/IntegrationTest.java`,
  `.../support/MutableClock.java`, `.../support/DatabaseRolesTest.java`

**Interfaces:**
- Produces: `@IntegrationTest` meta-annotation (SpringBootTest, random port, shared
  Testcontainers PostgreSQL 16 started once per JVM, datasource user `tms_app`, Flyway user
  `tms_owner`, `MutableClock` bean replacing `Clock`). `MutableClock extends Clock` with
  `void set(Instant)` and `void advance(Duration)`. Also `JdbcClient ownerJdbc()` helper
  on a test-only owner DataSource for fixture setup that must bypass RLS.

- [ ] **Step 1: Generate the project**

```bash
# from the repo root
curl -s "https://start.spring.io/starter.zip?type=gradle-project-kotlin&language=java&javaVersion=25&groupId=com.busfleet&artifactId=tms&name=tms&packageName=com.busfleet.tms&baseDir=backend&dependencies=web,security,oauth2-resource-server,jdbc,postgresql,flyway,validation,actuator,testcontainers" -o tms.zip && tar -xf tms.zip && rm tms.zip
```
Expected: `backend/gradlew` exists. Remove the generated `.gitignore` entries that
duplicate the root one; keep the generated `HELP.md` out of git.

- [ ] **Step 2: Roles script and Compose**

`01-roles.sql` creates `tms_owner` (LOGIN, password `owner_dev`) and `tms_app` (LOGIN,
password `app_dev`, NOSUPERUSER NOBYPASSRLS), creates database `tms` owned by `tms_owner`,
and grants `tms_app` CONNECT. `docker-compose.yml`: service `postgres`, image
`postgres:16`, port `5432:5432`, mounts the init folder to
`/docker-entrypoint-initdb.d`, named volume for data.

`application.yml`: datasource `jdbc:postgresql://localhost:5432/tms` user `tms_app`;
`spring.flyway.user: tms_owner`; `spring.jackson` default; `spring.task.scheduling`
enabled. `application-dev.yml`: dev passwords and `tms.jwt.secret` (dev-only 64-char
value).

- [ ] **Step 3: Write the failing test `DatabaseRolesTest`**

- `appRoleIsNotSuperuserAndDoesNotBypassRls`: `select rolsuper, rolbypassrls from pg_roles
  where rolname = current_user` returns `false, false`, and `current_user` is `tms_app`.
- `clockIsMutable`: inject `Clock`; after `set(Instant.parse("2026-12-16T00:00:00Z"))`,
  `clock.instant()` equals that instant.

The container uses `withCopyFileToContainer` of the same `01-roles.sql` into
`/docker-entrypoint-initdb.d/`, so tests and dev share one roles script.

- [ ] **Step 4: Run and verify it fails, then implement `ClockConfig` (`@Bean Clock
  clock()` returning `Clock.systemUTC()`) and the test support classes until it passes**

Run: `./gradlew test --tests '*DatabaseRolesTest'`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add docker-compose.yml backend && git commit -m "feat(backend): scaffold Spring Boot app with Postgres roles and test harness"
```

---

### Task 2: Tenancy and row-level security

**Files:**
- Create: `backend/src/main/resources/db/migration/V1__tenancy.sql`
- Create: `.../tenant/TenantContext.java`, `.../tenant/TenantTransactionManager.java`,
  `.../tenant/TenantSettings.java`, `.../tenant/TenantRepository.java`
- Test: `.../tenant/RowLevelSecurityTest.java`

**Interfaces:**
- Produces:
  - `TenantContext`: `static void set(UUID tenantId)`, `static Optional<UUID> current()`,
    `static void clear()`, `static <T> T callAs(UUID tenantId, Supplier<T> work)` (sets,
    runs, restores the previous value).
  - `TenantTransactionManager extends JdbcTransactionManager`, registered as the primary
    `PlatformTransactionManager`; overrides `prepareTransactionalConnection` to run
    `select set_config('app.tenant_id', ?, true)` with `TenantContext.current()` or `''`.
  - `record TenantSettings(UUID tenantId, String name, String ticketPrefix, boolean
    segmentResaleEnabled, int holdMinutes, int quotaCutoffMinutes, long
    refundApprovalLimitPoisha, boolean isDemo)`; `TenantRepository.current():
    TenantSettings`.
- Schema (V1): `btree_gist` extension; `tenant(id uuid pk, name, ticket_prefix varchar(4)
  unique, segment_resale_enabled bool default true, hold_minutes int default 5,
  quota_cutoff_minutes int default 120, refund_approval_limit_poisha bigint default
  100000, is_demo bool default false, created_at)` with RLS on `id`; grant pattern
  for `tms_app` (SELECT/INSERT/UPDATE/DELETE on tables, USAGE on sequences), plus
  `ALTER DEFAULT PRIVILEGES` so later migrations' tables are granted too.

- [ ] **Step 1: Write the failing tests in `RowLevelSecurityTest`**

Fixtures via `ownerJdbc()`: tenants A and B.
- `seesOnlyOwnTenantRow`: inside a transaction as A, `select count(*) from tenant`
  (no WHERE) = 1 and the id is A.
- `seesNothingWithoutTenant`: transaction with no `TenantContext` → `select count(*) from
  tenant` = 0.
- `cannotInsertRowForOtherTenant`: as A, `insert into tenant(id, ...)` with id B →
  exception whose message contains `row-level security`.
- `settingIsTransactionLocal`: after a transaction as A commits, a new transaction with
  no tenant sees 0 rows (pooled connection must not leak A).

- [ ] **Step 2: Run, verify they fail** — `./gradlew test --tests '*RowLevelSecurityTest'`
  Expected: FAIL (table `tenant` does not exist).

- [ ] **Step 3: Write V1 and the four tenant classes per Interfaces**

- [ ] **Step 4: Run, verify all pass** — same command, Expected: PASS (4 tests).

- [ ] **Step 5: Commit** — `git commit -m "feat(tenant): tenant table with RLS enforced per transaction"`

---

### Task 3: Identity, login and JWT

**Files:**
- Create: `db/migration/V2__identity.sql`
- Create: `.../identity/Role.java`, `CurrentUser.java`, `AuthController.java`,
  `AuthService.java`, `JwtService.java`, `RefreshTokenRepository.java`,
  `SecurityConfig.java`, `TenantFromJwtFilter.java`
- Create: `.../common/ApiException.java`, `.../common/ErrorCode.java`,
  `.../common/ApiErrorHandler.java`
- Test: `.../identity/AuthApiTest.java`, `.../support/TestAuth.java`

**Interfaces:**
- Produces:
  - `enum Role { OWNER, MANAGER, COUNTERMAN, SUPERVISOR, AGENT }`
  - `record CurrentUser(UUID userId, UUID tenantId, Role role, UUID counterId /* nullable */)`;
    `CurrentUser.get()` static, from the security context; throws `ApiException(UNAUTHORIZED)`
    if absent.
  - `enum ErrorCode` with the codes and HTTP statuses from Global Constraints;
    `ApiException(ErrorCode code, String message)`. `ApiErrorHandler` maps it to
    `{"code","message"}`, bean-validation failures to `VALIDATION`, and any
    `DataIntegrityViolationException` whose SQLState is `23P01` to `SEAT_TAKEN`.
  - `POST /api/v1/auth/login` body `{phone, password}` → 200
    `{accessToken, refreshToken, user: {id, name, role, tenantId, counterId, locale}}`;
    wrong phone or password → 401 `UNAUTHORIZED` (same message for both).
  - `POST /api/v1/auth/refresh` body `{refreshToken}` → same shape, old refresh token
    revoked (rotation); reused or revoked token → 401.
  - JWT HS256, claims `sub`=userId, `tid`=tenantId, `role`, `cid`=counterId; access token
    15 minutes, refresh token 30 days (random 32 bytes, base64url, stored SHA-256 hashed).
  - `TenantFromJwtFilter` sets `TenantContext` from `tid` for the request and clears it after.
  - `TestAuth.login(String phone): String accessToken` and `TestAuth.bearer(phone):
    HttpHeaders` for later tests.
- Schema (V2): `counter(id, tenant_id, name, stop_name)`; `app_user(id, tenant_id, name,
  phone varchar(11) unique across all tenants, password_hash, role, counter_id null fk,
  locale varchar(2) default 'bn', bangla_numerals bool default true, active bool)`;
  `refresh_token(id, tenant_id, user_id, token_hash, expires_at, revoked_at)`. RLS on all.
  Function `auth_lookup(p_phone text) returns table(user_id, tenant_id, password_hash,
  role, counter_id, active)` as `SECURITY DEFINER` owned by `tms_owner`, `search_path`
  pinned, EXECUTE granted to `tms_app` — the only cross-tenant read. Refresh lookup uses
  `auth_refresh_lookup(p_token_hash text)` built the same way.
- Passwords: `PasswordEncoderFactories.createDelegatingPasswordEncoder()`.

- [ ] **Step 1: Write the failing tests in `AuthApiTest`** (fixtures via `ownerJdbc()`:
  tenant A with counterman `01700000003` / `demo1234` bound to a counter)

- `loginReturnsTokensAndUser`: 200, `user.role` = `COUNTERMAN`, `user.counterId` set.
- `wrongPasswordIs401`, `unknownPhoneIs401`: both 401, identical `message`.
- `apiWithoutTokenIs401`: `GET /api/v1/trips` without header → 401 JSON code `UNAUTHORIZED`.
- `refreshRotatesToken`: refresh works once; second use of the same refresh token → 401.
- `inactiveUserCannotLogin`: `active=false` → 401.

- [ ] **Step 2: Run, verify fail** — `./gradlew test --tests '*AuthApiTest'`

- [ ] **Step 3: Implement V2 and the classes per Interfaces**

- [ ] **Step 4: Run, verify pass** — Expected: PASS (6 tests); `RowLevelSecurityTest` still passes.

- [ ] **Step 5: Commit** — `git commit -m "feat(identity): phone login with JWT and rotating refresh tokens"`

---

### Task 4: Master data, demo seed and reset command

**Files:**
- Create: `db/migration/V3__master_data.sql`
- Create: `.../masterdata/` records `Bus`, `SeatLayout`, `Seat`, `Route`, `RouteStop`,
  `Staff`; `MasterDataRepository.java`; `FareService.java`
- Create: `.../demo/DemoSeeder.java`, `.../demo/DemoResetRunner.java`,
  `src/main/resources/application-reset-demo.yml`
- Test: `.../demo/DemoSeederTest.java`, `.../masterdata/FareServiceTest.java`

**Interfaces:**
- Schema (V3, RLS on all): `staff(id, tenant_id, name, phone, type DRIVER|SUPERVISOR|HELPER,
  licence_no null)`; `seat_layout(id, tenant_id, name, rows, cols)`; `seat(tenant_id,
  layout_id, seat_no varchar(4), row_no, col_no, pk(layout_id, seat_no))`; `bus(id,
  tenant_id, registration_no, layout_id, bus_type AC|NON_AC)`; `route(id, tenant_id, name)`;
  `route_stop(tenant_id, route_id, seq int >= 1, stop_name, stop_name_bn,
  minutes_from_origin int >= 0, pk(route_id, seq))`; `fare(tenant_id, route_id, bus_type,
  from_seq, to_seq, amount_poisha, pk(route_id, bus_type, from_seq, to_seq), check
  from_seq < to_seq)`; `trip(id, tenant_id, route_id, bus_id, departs_at timestamptz,
  driver_staff_id, supervisor_staff_id, status SCHEDULED|DEPARTED|CANCELLED)`.
- `MasterDataRepository`: `List<RouteStop> stops(UUID routeId)` ordered by seq;
  `List<Seat> seats(UUID layoutId)`; `Optional<Trip> trip(UUID tripId)`;
  `Bus bus(UUID busId)`.
- `FareService.fare(UUID routeId, BusType type, int fromSeq, int toSeq): long` (poisha);
  missing fare → `ApiException(INVALID_SEGMENT)`.
- `DemoSeeder.seed(Instant now)`: runs on the owner connection, inserts both tenants:
  - Demo tenant id `00000000-0000-0000-0000-00000000d001`, name `Demo Paribahan`, prefix
    `DP`, `is_demo = true`. Counters `Dhaka (Sayedabad)` and `Cumilla`.
  - Users (password `demo1234`): owner `01700000001`, manager `01700000002`, counterman
    Dhaka `01700000003`, counterman Cumilla `01700000004`, supervisor `01700000005`.
  - Route `Dhaka - Chattogram`: seq 1 Dhaka (ঢাকা) 0 min, 2 Cumilla (কুমিল্লা) 120,
    3 Feni (ফেনী) 210, 4 Chattogram (চট্টগ্রাম) 330.
  - NON_AC fares in taka: 1-2 350, 1-3 450, 1-4 600, 2-3 200, 2-4 400, 3-4 250.
  - Layout `2+2 Non-AC 40`: rows A-J, cols 1-4, seat_no `A1`..`J4`.
  - 2 NON_AC buses `DHAKA METRO-BA 11-0001`, `DHAKA METRO-BA 11-0002`; 2 drivers,
    2 supervisors.
  - Trips departing at `now` + 1h, + 4h, + 8h, + 30h (each rounded up to the next 15
    minutes), plus tomorrow 07:00, 14:00 and 22:00 Asia/Dhaka.
  - Cancellation policy rows (table comes in Task 10; seeder inserts them from Task 10 on).
  - Second tenant `00000000-0000-0000-0000-00000000d002`, `Test Paribahan`, prefix `TP`,
    `is_demo = true`, one counterman `01800000001` / `demo1234`, one bus, one trip at
    `now` + 4h on its own route.
- `DemoSeeder.resetAll(Instant now)`: resets both demo tenants (used by tests and the runner).
- `DemoSeeder.reset(UUID tenantId, Instant now)`: refuses (`IllegalStateException`) unless
  `is_demo`; deletes that tenant's rows from every table (children first, including
  `audit_log`), then re-seeds it.
- `DemoResetRunner`: active only in profile `reset-demo`; non-web; datasource =
  `tms_owner`; resets both demo tenants with `clock.instant()` and exits. Run with
  `./gradlew bootRun --args='--spring.profiles.active=dev,reset-demo'`.

- [ ] **Step 1: Write the failing tests**

`DemoSeederTest`:
- `seedCreatesDemoOperator`: 2 counters, 5 users, 4 stops, 6 fares, 40 seats, 2 buses,
  7 trips for the demo tenant.
- `relativeTripsAreAheadOfNow`: with clock at `2026-12-16T04:00:00Z`, the earliest trip
  departs at `2026-12-16T05:00:00Z` and the latest relative one at `2026-12-17T10:00:00Z`.
- `resetIsRepeatable`: reset twice → same counts as one seed; tenant B untouched.
- `resetRefusesNonDemoTenant`: a tenant with `is_demo=false` → `IllegalStateException`.

`FareServiceTest`: `fareForCumillaToChattogramIs400Taka` → `40000`;
`missingFareIsInvalidSegment` (from 3 to 2) → `INVALID_SEGMENT`.

- [ ] **Step 2: Run, verify fail** — `./gradlew test --tests '*DemoSeederTest' --tests '*FareServiceTest'`

- [ ] **Step 3: Implement V3, repository, FareService, seeder, runner per Interfaces**

- [ ] **Step 4: Run, verify pass**, then run the reset against the dev database:
  `docker compose up -d` then the bootRun command above. Expected: exits 0, log line
  `Demo tenants reset`.

- [ ] **Step 5: Commit** — `git commit -m "feat(masterdata): routes, buses, fares and demo seed/reset"`

---

### Task 5: Append-only audit log

**Files:**
- Create: `db/migration/V4__audit.sql`, `.../audit/AuditService.java`,
  `.../audit/AuditAction.java`
- Test: `.../audit/AuditLogTest.java`

**Interfaces:**
- Schema: `audit_log(id bigserial, tenant_id, user_id, action, entity_type, entity_id uuid,
  before_json jsonb null, after_json jsonb null, at timestamptz)`; RLS; then
  `REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM tms_app`.
- `enum AuditAction { TICKET_SOLD, TICKET_CANCELLED, REFUND_PAID, CASH_CLOSED,
  CASH_CLOSING_CORRECTED }`
- `AuditService.record(AuditAction action, String entityType, UUID entityId, Object before,
  Object after)`: user and tenant from `CurrentUser`, time from `Clock`, objects serialised
  with the app's JSON mapper. Must be called inside the caller's transaction (propagation
  MANDATORY).

- [ ] **Step 1: Failing tests** — `recordWritesRow` (row present with user, action, after
  JSON); `appRoleCannotUpdateAudit` and `appRoleCannotDeleteAudit` (SQL as `tms_app` →
  exception containing `permission denied`); `recordOutsideTransactionFails`.
- [ ] **Step 2: Run, verify fail** — `./gradlew test --tests '*AuditLogTest'`
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run, verify pass** (4 tests)
- [ ] **Step 5: Commit** — `git commit -m "feat(audit): append-only audit log enforced by grants"`

---

### Task 6: Trips API

**Files:**
- Create: `.../trip/TripController.java`, `.../trip/TripQueries.java`,
  `.../trip/TripSummary.java`, `.../trip/TripDetail.java`
- Test: `.../trip/TripApiTest.java`

**Interfaces:**
- `GET /api/v1/trips?date=YYYY-MM-DD` (date in Asia/Dhaka; default today) → `TripSummary[]`
  ordered by `departsAt`: `{id, routeName, departsAt, busRegistrationNo, busType, status,
  seatsTotal, seatsSold}` where `seatsSold` = count of distinct seat_no with a SOLD
  allocation (filled from Task 8 on; 0 until then).
- `GET /api/v1/trips/{id}` → `TripDetail {id, routeName, departsAt, status, bus{id,
  registrationNo, busType}, stops[{seq, name, nameBn, departsAt}], layout{rows, cols,
  seats[{seatNo, row, col}]}, segmentResaleEnabled}`; stop `departsAt` = trip
  departure + `minutes_from_origin`. Unknown or other tenant's id → 404 `NOT_FOUND`.
- Any authenticated role may read.

- [ ] **Step 1: Failing tests** (seeded via `DemoSeeder` at a fixed clock):
  `listsTripsByDhakaDate` (clock `2026-12-16T04:00:00Z` = 10:00 Dhaka: `date=2026-12-16`
  → 3 trips (+1h, +4h, +8h); `date=2026-12-17` → 4 trips (+30h and 07:00, 14:00, 22:00));
  `detailHasStopTimes` (Cumilla `departsAt` = trip + 120 min); `otherTenantTripIs404`
  (Test Paribahan counterman requests a Demo trip → 404).
- [ ] **Step 2: Run, verify fail** — `./gradlew test --tests '*TripApiTest'`
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run, verify pass**
- [ ] **Step 5: Commit** — `git commit -m "feat(trip): trip list and detail API"`

---

### Task 7: Seat allocation core: holds, segments, seat map

**Files:**
- Create: `db/migration/V5__seat_allocation.sql`
- Create: `.../booking/SeatAllocationRepository.java`, `.../booking/SeatService.java`,
  `.../booking/SeatController.java`, `.../booking/SeatMap.java`,
  `.../booking/Segment.java`, `.../booking/HoldSweeper.java`
- Test: `.../booking/SeatHoldTest.java`, `.../booking/SegmentTest.java`

**Interfaces:**
- Schema:
  ```sql
  create table seat_allocation (
    id uuid primary key, tenant_id uuid not null references tenant,
    trip_id uuid not null references trip, seat_no varchar(4) not null,
    from_seq int not null, to_seq int not null check (from_seq < to_seq),
    status varchar(10) not null check (status in ('HELD','SOLD','CANCELLED','EXPIRED')),
    held_by uuid not null references app_user, expires_at timestamptz,
    client_id uuid unique, created_at timestamptz not null,
    exclude using gist (trip_id with =, seat_no with =,
      int4range(from_seq, to_seq) with &&) where (status in ('HELD','SOLD'))
  );
  ```
  Plus `counter_quota(id, tenant_id, trip_id, counter_id null, agent_id null, seat_nos
  text[], cutoff_at, status ACTIVE|RELEASED)` created but unused (spec non-goal).
  Function `expire_stale_holds(p_now timestamptz) returns int`, SECURITY DEFINER owned by
  `tms_owner`, updates HELD rows with `expires_at < p_now` to EXPIRED across tenants.
- `record Segment(int fromSeq, int toSeq)`; `Segment.validate(int stopCount, boolean
  resaleEnabled)` → `INVALID_SEGMENT` if `fromSeq < 1`, `toSeq > stopCount`,
  `fromSeq >= toSeq`, or resale disabled and not `(1, stopCount)`.
- `SeatService`:
  - `Hold hold(UUID tripId, String seatNo, Segment seg)` → `record Hold(UUID allocationId,
    Instant expiresAt)`. Checks in order: trip exists (404), status SCHEDULED and boarding
    stop departure (`departs_at + minutes(fromSeq)`) is after now, else `SALES_CLOSED`;
    seat exists in the bus layout (`INVALID_SEGMENT`); segment valid; requires
    `CurrentUser.role == COUNTERMAN` (`FORBIDDEN`). Before inserting, in the same
    transaction, sets this trip+seat's HELD rows with `expires_at < now` to EXPIRED. Insert
    status HELD, `expires_at = now + hold_minutes`. Constraint violation → `SEAT_TAKEN`.
  - `void release(UUID allocationId)`: own HELD row → EXPIRED; other user's →
    `HOLD_NOT_YOURS`; not HELD → `HOLD_NOT_ACTIVE`.
  - `SeatMap seatMap(UUID tripId, Segment seg)` → `{tripId, fromSeq, toSeq,
    seats[{seatNo, state}]}` with `state` one of `FREE`, `HELD_BY_ME`, `HELD`, `SOLD`,
    computed for overlap with `seg` only; HELD rows past `expires_at` count as FREE.
- HTTP: `GET /api/v1/trips/{id}/seats?fromSeq=&toSeq=` → SeatMap;
  `POST /api/v1/trips/{id}/holds` body `{seatNo, fromSeq, toSeq}` → 201 Hold;
  `DELETE /api/v1/holds/{allocationId}` → 204.
- `HoldSweeper`: `@Scheduled(fixedDelay = 30s)` calls `expire_stale_holds(clock.instant())`;
  bean only when `tms.sweeper.enabled` is true (default true, false in tests).

- [ ] **Step 1: Failing tests**

`SegmentTest` (unit): `rejectsReversed` (3,2), `rejectsOutOfRange` (0,2) and (1,5) with
4 stops, `resaleOffRequiresFullRoute` ((1,2) invalid, (1,4) valid).

`SeatHoldTest` (integration, counterman Dhaka unless stated, trip at +8h):
- `holdThenOverlappingHoldIsSeatTaken`: A1 (1,3) ok; Cumilla counterman A1 (2,4) → 409 `SEAT_TAKEN`.
- `adjacentSegmentsBothSucceed`: A1 (1,2) and A1 (2,4) both 201.
- `staleHoldDoesNotBlockNewHold`: hold A1 (1,4); advance clock 6 min (no sweeper run);
  Cumilla counterman holds A1 (2,3) → 201.
- `sweeperExpiresAcrossTenants`: holds in both tenants, advance 6 min, call
  `expire_stale_holds` → returns 2, statuses EXPIRED.
- `seatMapStates`: after own hold A1 (1,2) and other's hold A2 (1,4): map for (1,3) shows
  A1 `HELD_BY_ME`, A2 `HELD`, A3 `FREE`; map for (2,4) shows A1 `FREE`.
- `holdAfterBoardingDepartureIsSalesClosed`: trip at +1h, clock advanced 1h → `SALES_CLOSED`;
  but Cumilla counterman holding (2,4) on the same trip at that same moment → 201 (the bus
  reaches Cumilla 120 minutes after departure).
- `releaseOthersHoldIsRefused` → `HOLD_NOT_YOURS`.
- `ownerCannotHold` → 403 `FORBIDDEN`.

- [ ] **Step 2: Run, verify fail** — `./gradlew test --tests '*SegmentTest' --tests '*SeatHoldTest'`
- [ ] **Step 3: Implement V5 and classes per Interfaces**
- [ ] **Step 4: Run, verify pass** (all listed tests)
- [ ] **Step 5: Commit** — `git commit -m "feat(booking): segment seat holds guarded by exclusion constraint"`

---

### Task 8: Selling tickets, ticket numbers, fake SMS

**Files:**
- Create: `db/migration/V6__tickets_sms.sql`
- Create: `.../booking/TicketService.java`, `.../booking/TicketController.java`,
  `.../booking/Ticket.java`, `.../booking/TicketNumbers.java`,
  `.../booking/PhoneNumbers.java`, `.../booking/events/TicketSold.java`
- Create: `.../sms/SmsGateway.java`, `.../sms/FakeSmsGateway.java`,
  `.../sms/TicketSmsListener.java`, `.../sms/SmsLogRepository.java`
- Modify: `.../demo/DemoSeeder.java` (seed `ticket_sequence` per tenant; delete new tables)
- Test: `.../booking/SellTicketTest.java`, `.../booking/PhoneNumbersTest.java`,
  `.../sms/TicketSmsTest.java`

**Interfaces:**
- Schema: `ticket(id, tenant_id, allocation_id unique, ticket_no unique per tenant,
  trip_id, seat_no, from_seq, to_seq, passenger_name, passenger_phone varchar(11),
  fare_poisha, sold_by_user, sold_by_counter, sold_at)`; `ticket_sequence(tenant_id pk,
  next_value bigint)` (seeded per tenant); `sms_log(id, tenant_id, ticket_id null, phone,
  body, provider, status SENT|FAILED, cost_poisha, created_at)`. RLS on all.
- `TicketNumbers.next(): String` = `prefix + "-" + %06d` from
  `update ticket_sequence set next_value = next_value + 1 ... returning` in the sale
  transaction (e.g. `DP-000001`).
- `PhoneNumbers.normalise(String): String` → strips spaces/dashes and a `+880`/`880`
  prefix to a leading `0`; must match `^01[3-9]\d{8}$` else `VALIDATION`.
- `TicketService.sell(SellRequest req): Ticket` where `record SellRequest(UUID
  allocationId /* nullable */, UUID tripId, String seatNo, Integer fromSeq, Integer toSeq,
  String passengerName, String passengerPhone)`:
  - with `allocationId`: row must be HELD, held by the current user (`HOLD_NOT_YOURS`),
    not past `expires_at` (`HOLD_NOT_ACTIVE`); flip to SOLD in place.
  - without: same checks as `SeatService.hold` then insert SOLD directly.
  - fare from `FareService` by the bus type; counter from `CurrentUser.counterId`;
    audit `TICKET_SOLD`; publish `TicketSold(UUID tenantId, UUID ticketId, UUID tripId,
    UUID counterId, long farePoisha, Instant soldAt)`.
  - `record Ticket(UUID id, String ticketNo, UUID tripId, String seatNo, int fromSeq,
    int toSeq, String boardingStop, String droppingStop, Instant boardingDepartsAt,
    String passengerName, String passengerPhone, long farePoisha, String
    counterName, Instant soldAt, String status /* SOLD|CANCELLED */)`.
- HTTP: `POST /api/v1/tickets` → 201 Ticket; `GET /api/v1/tickets/{id}` → Ticket;
  `GET /api/v1/tickets?ticketNo=DP-000001` → Ticket (for reprint and cancel lookup).
- `SmsGateway.send(String phone, String body): SmsResult(boolean ok, long costPoisha)`.
  `FakeSmsGateway` (default bean) logs and returns ok, cost 0. `TicketSmsListener`:
  `@TransactionalEventListener(AFTER_COMMIT)` + `@Async`; sets `TenantContext` from the
  event; body in Bangla: `টিকিট {ticketNo}: {boardingBn} থেকে {droppingBn}, আসন {seatNo},
  {Dhaka time d MMM h:mm a}, ভাড়া ৳{taka}। Demo Paribahan` (tenant name); writes
  `sms_log` with SENT or FAILED. Exceptions never propagate.

- [ ] **Step 1: Failing tests**

`PhoneNumbersTest`: `passengerPhoneIsNormalised` (`+8801712345678`, `8801712345678`,
`017-1234-5678` → `01712345678`); `rejectsLandlineAndShort` (`0212345678`, `0171234567`)
→ `VALIDATION`.

`SellTicketTest` (trip at +8h, Dhaka counterman):
- `sellFromHold`: hold A1 (1,4), sell → 201, `ticketNo` `DP-000001`, `farePoisha` `60000`,
  allocation status SOLD.
- `sellDirectWithoutHold`: B1 (2,3) → fare `20000`, `boardingStop` `Cumilla`.
- `sellWithAnotherUsersHoldIsRefused` → 409 `HOLD_NOT_YOURS`.
- `sellWithExpiredHoldIsRefused`: advance 6 min → 409 `HOLD_NOT_ACTIVE`.
- `ticketNumbersIncrementPerTenant`: two sales → `DP-000001`, `DP-000002`; first Test
  Paribahan sale → `TP-000001`.
- `saleWritesAuditRow`: one `TICKET_SOLD` row for the ticket id.
- `tripListCountsSoldSeats`: after 2 sales on different seats, `seatsSold` = 2.

`TicketSmsTest`: `smsLoggedAfterSale` (await up to 5 s: one `sms_log` row SENT, body
contains `DP-000001` and `আসন A1`); `smsFailureDoesNotFailSale` (gateway bean replaced
with one that throws → sale 201, `sms_log` row FAILED).

- [ ] **Step 2: Run, verify fail** — `./gradlew test --tests '*PhoneNumbersTest' --tests '*SellTicketTest' --tests '*TicketSmsTest'`
- [ ] **Step 3: Implement V6 and classes per Interfaces**
- [ ] **Step 4: Run, verify pass**; full suite `./gradlew test` passes.
- [ ] **Step 5: Commit** — `git commit -m "feat(booking): ticket sales with numbering, audit and fake SMS"`

---

### Task 9: Concurrency proof

**Files:**
- Test: `.../booking/ConcurrentSaleTest.java`

**Interfaces:**
- Consumes: `POST /api/v1/tickets` (direct sale) from Task 8; tokens for both seeded
  countermen.

- [ ] **Step 1: Write `ConcurrentSaleTest`**

- `onlyOneOfManyOverlappingSalesWins`: 50 tasks on a fixed thread pool of 16, released
  together by a `CountDownLatch`, each direct-selling seat C1 on the +8h trip with
  segments alternating (1,4), (1,3), (2,4) (all overlap), split between the two
  countermen. Assert exactly 1 response 201, 49 responses 409 `SEAT_TAKEN`, zero 5xx,
  and `select count(*) from seat_allocation where seat_no='C1' and status='SOLD'` = 1.
- `adjacentSegmentsBothWinUnderContention`: 20 tasks on (1,2) and 20 on (2,4) for seat C2
  → exactly 2 successes, one per segment.

- [ ] **Step 2: Run** — `./gradlew test --tests '*ConcurrentSaleTest'` Expected: PASS. If
  any 5xx appears, fix the error mapping in `ApiErrorHandler` (constraint violations can
  surface wrapped; unwrap to SQLState `23P01`), not the test.
- [ ] **Step 3: Commit** — `git commit -m "test(booking): prove no double booking under contention"`

---

### Task 10: Cancellation with policy refunds

**Files:**
- Create: `db/migration/V7__cancellation.sql`
- Create: `.../booking/CancellationService.java`, `.../booking/RefundPolicy.java`,
  `.../booking/Refund.java`, `.../booking/events/TicketCancelled.java`
- Modify: `.../booking/TicketController.java` (add cancel endpoint),
  `.../demo/DemoSeeder.java` (seed policy bands)
- Test: `.../booking/RefundPolicyTest.java`, `.../booking/CancelTicketTest.java`

**Interfaces:**
- Schema: `cancellation_policy(id, tenant_id, min_minutes_before int, max_minutes_before
  int null, refund_percent int check 0..100)`; `refund(id, tenant_id, ticket_id unique,
  amount_poisha, percent, reason, requested_by, approved_by null, paid_by_counter,
  status PAID, created_at)`. RLS on both.
- `RefundPolicy.refundFor(long farePoisha, Duration beforeBoarding, List<Band> bands):
  RefundQuote(int percent, long amountPoisha)`; band chosen with `min <= minutes <
  max` (null max = unbounded); amount = `farePoisha * percent / 100` then rounded down to
  a multiple of 100.
- `CancellationService.cancel(UUID ticketId, String reason): Refund` → `record
  Refund(UUID id, UUID ticketId, String ticketNo, int percent, long amountPoisha, Instant
  createdAt)`. Rules: requires COUNTERMAN; any counter of the tenant may cancel; boarding
  departure already passed → `TRIP_DEPARTED`; already cancelled → `ALREADY_CANCELLED`;
  sets allocation CANCELLED (ticket row untouched; `Ticket.status` derives from the
  allocation); inserts refund with `paid_by_counter` = current counter; audit
  `TICKET_CANCELLED` and `REFUND_PAID`; publishes `TicketCancelled(tenantId, ticketId,
  tripId, counterId, refundPoisha, Instant at)`.
- HTTP: `POST /api/v1/tickets/{id}/cancel` body `{reason}` → 200 Refund.

- [ ] **Step 1: Failing tests**

`RefundPolicyTest` (unit, seed bands, fare 45000):
- `moreThan24hIs90`: 30h → 90%, `40500` → rounded to `40500` (already whole taka).
- `bandBoundariesAreInclusiveOfLowerBound`: exactly 24h → 90%; exactly 2h → 50%;
  1h59m → 0%, amount 0.
- `roundsDownToWholeTaka`: fare 35050, 50% → `17500`.

`CancelTicketTest`:
- `cancelGivesBandRefund`: sell on +30h, +8h, +1h trips (1,4) fare 60000 → refunds
  54000, 30000, 0.
- `seatIsFreeAfterCancel`: the same seat/segment can be held again → 201.
- `otherCounterCanCancel`: Dhaka sells, Cumilla cancels → refund `paid_by_counter` =
  Cumilla.
- `cancelTwiceIsRefused` → 409 `ALREADY_CANCELLED`.
- `cancelAfterBoardingDepartureIsRefused`: advance clock past the boarding stop time →
  409 `TRIP_DEPARTED`.
- `ticketShowsCancelled`: `GET /api/v1/tickets/{id}` → `status` `CANCELLED`.

- [ ] **Step 2: Run, verify fail** — `./gradlew test --tests '*RefundPolicyTest' --tests '*CancelTicketTest'`
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run, verify pass**; `./gradlew test` passes.
- [ ] **Step 5: Commit** — `git commit -m "feat(booking): cancellation with policy-band refunds"`

---

### Task 11: Departure sheet API

**Files:**
- Create: `.../booking/DepartureSheetController.java`, `.../booking/DepartureSheet.java`
- Test: `.../booking/DepartureSheetTest.java`

**Interfaces:**
- `GET /api/v1/trips/{id}/departure-sheet` → `DepartureSheet {tripId, routeName,
  departsAt, busRegistrationNo, driverName, supervisorName, printedAt, lines[{seatNo,
  passengerName, passengerPhone, boardingStop, droppingStop, counterName, farePoisha}],
  totalsByCounter[{counterName, tickets, farePoisha}], emptySeatSegments, totalTickets,
  totalFarePoisha}`. Lines: SOLD only, ordered by seat row then col, then from_seq.
  `emptySeatSegments` = for each seat, the number of maximal unsold stop ranges (a seat
  with nothing sold counts 1; a seat sold (2,4) on a 4-stop route counts 1 for (1,2)).
  `printedAt` = clock now. Allowed for COUNTERMAN, MANAGER, OWNER.

- [ ] **Step 1: Failing tests** — `sheetListsSoldSeatsOnly` (2 sold, 1 cancelled, 1 held
  → 2 lines); `totalsByCounter` (Dhaka 1 ticket 60000, Cumilla 1 ticket 40000);
  `emptySeatSegmentsCountsGaps` (A1 sold (2,3) → A1 contributes 2; 40-seat bus with only
  that sale → 41); `sheetHasCrewNames`.
- [ ] **Step 2: Run, verify fail** — `./gradlew test --tests '*DepartureSheetTest'`
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run, verify pass**
- [ ] **Step 5: Commit** — `git commit -m "feat(booking): departure sheet API"`

---

### Task 12: Shift cash closing

**Files:**
- Create: `db/migration/V8__cash_closing.sql`
- Create: `.../cash/CashService.java`, `.../cash/CashController.java`,
  `.../cash/CashClosing.java`, `.../cash/CashPosition.java`,
  `.../cash/events/CashClosed.java`
- Test: `.../cash/CashClosingTest.java`

**Interfaces:**
- Schema: `cash_closing(id, tenant_id, counter_id, period_start timestamptz, period_end
  timestamptz, expected_poisha, actual_poisha, difference_poisha, closed_by,
  supersedes_id null unique references cash_closing, created_at)`. RLS. The app role gets
  no UPDATE or DELETE on it (corrections are new rows).
- `CashService.position(UUID counterId): CashPosition {counterId, counterName,
  periodStart, salesPoisha, refundsPoisha, expectedPoisha, ticketCount, refundCount}` for
  the open period `(last closing's period_end, now]` (first period starts at the epoch).
  Expected may be negative.
- `CashService.close(long actualPoisha): CashClosing` for `CurrentUser.counterId`
  (COUNTERMAN only); `period_end` = now; difference = actual - expected; audit
  `CASH_CLOSED`; publishes `CashClosed(tenantId, counterId, closingId, expectedPoisha,
  actualPoisha, differencePoisha, Instant at)`.
- `CashService.correct(UUID closingId, long actualPoisha): CashClosing` (MANAGER only):
  new row with same counter and period, recomputed expected, `supersedes_id` set; a
  closing already superseded → 409 `ALREADY_CORRECTED`.
- `record CashClosing(UUID id, UUID counterId, Instant periodStart, Instant periodEnd, long
  expectedPoisha, long actualPoisha, long differencePoisha, UUID supersedesId)`.
- HTTP: `GET /api/v1/cash/position` (counterman: own counter) → CashPosition;
  `POST /api/v1/cash/closings` `{actualPoisha}` → 201; `POST
  /api/v1/cash/closings/{id}/corrections` `{actualPoisha}` → 201;
  `GET /api/v1/cash/closings?date=YYYY-MM-DD` (Dhaka date of `period_end`; MANAGER/OWNER
  all counters, COUNTERMAN own) → list.

- [ ] **Step 1: Failing tests**
- `expectedIsSalesMinusRefunds`: Dhaka sells 60000 and 45000, cancels the 45000 one on a
  +8h trip (refund 22500) → expected `82500`.
- `closeRecordsDifference`: actual 82000 → difference `-500`.
- `nextPeriodStartsAfterClosing`: after closing, a new sale of 35000 → position expected
  `35000`, `periodStart` = previous `period_end`.
- `saleAtClosingInstantCountedOnce`: sale and closing at the same clock instant → sale in
  the closed period; next position expected 0.
- `refundByOtherCounterCanMakeExpectedNegative`: Cumilla cancels a Dhaka ticket on a
  +30h trip → Cumilla expected `-54000`.
- `managerCorrectionSupersedes`: correction with actual 82500 → new row difference 0,
  `supersedesId` = original; second correction of the original → 409 `ALREADY_CORRECTED`.
- `countermanCannotCorrect` → 403.
- `closingWritesAudit`.

- [ ] **Step 2: Run, verify fail** — `./gradlew test --tests '*CashClosingTest'`
- [ ] **Step 3: Implement**
- [ ] **Step 4: Run, verify pass**; full `./gradlew test` passes.
- [ ] **Step 5: Commit** — `git commit -m "feat(cash): shift-based cash closing with manager corrections"`

---

### Task 13: Dev run-through and API notes for Plan 2

**Files:**
- Create: `backend/README.md`, `backend/api.http` (IntelliJ HTTP client file)

- [ ] **Step 1: Write `api.http`** with a request for every endpoint above in demo order:
  login as `01700000003`, list trips, seat map (1,4), hold A1, sell, get ticket, departure
  sheet, cancel, cash position, close.
- [ ] **Step 2: Run it against the dev server**: `docker compose up -d`, reset demo
  (Task 4 command), `./gradlew bootRun --args='--spring.profiles.active=dev'`, execute
  `api.http` top to bottom. Expected: every request 2xx except where the file marks an
  expected 409.
- [ ] **Step 3: Write `README.md`**: prerequisites (Task 0), start DB, reset demo, run,
  test, demo logins table (phone, role, counter).
- [ ] **Step 4: Commit** — `git commit -m "docs(backend): run guide and API walkthrough"`
