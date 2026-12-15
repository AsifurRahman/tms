# TMS backend

Spring Boot 4.2 / Java 25 / PostgreSQL 16 API for bus-counter ticketing: auth, trips, seat holds, ticket sales and cancellations, departure sheets and cash closing. Counter and manager tooling only; there is no owner dashboard yet, and SMS is a fake that only writes to the log.

## Prerequisites

- JDK 25 (Eclipse Temurin)
- Docker Desktop (for PostgreSQL 16)

## Run

All commands from the repository root unless noted.

```sh
docker compose up -d                      # PostgreSQL on localhost:5432
cd backend
./gradlew bootRun --args='--spring.profiles.active=dev,reset-demo'   # wipe and re-seed the demo tenants
./gradlew bootRun --args='--spring.profiles.active=dev'              # start the API on http://localhost:8080
```

The `reset-demo` run does not start a web server. It resets both demo tenants in a single transaction and then exits by itself (exit code 0; non-zero if the reset failed and nothing was changed). Re-run it to get fresh trips (they are scheduled relative to the current time).

## Test

```sh
cd backend
./gradlew test
```

## Try the API

Open `backend/api.http` in IntelliJ and run the requests top to bottom (login, trips, seat map, hold, sell, ticket, departure sheet, a deliberate 409, cancel, cash position, cash close). Response handlers store the token and ids for the following requests.

Conventions:

- All timestamps in the API are UTC (ISO-8601). "Today" for `GET /api/v1/trips` is the Asia/Dhaka date.
- All money is in poisha (1 taka = 100 poisha).
- Errors are `{ "code": "...", "message": "..." }`, for example `409 SEAT_TAKEN`.
- `fromSeq` / `toSeq` are route stop numbers (Dhaka - Chattogram: 1 Dhaka, 2 Cumilla, 3 Feni, 4 Chattogram).

## Demo logins

Password for all: `demo1234`.

| Phone       | Role       | Counter            | Tenant        |
|-------------|------------|--------------------|---------------|
| 01700000001 | OWNER      | none               | Demo Paribahan |
| 01700000002 | MANAGER    | none               | Demo Paribahan |
| 01700000003 | COUNTERMAN | Dhaka (Sayedabad)  | Demo Paribahan |
| 01700000004 | COUNTERMAN | Cumilla            | Demo Paribahan |
| 01700000005 | SUPERVISOR | none               | Demo Paribahan |
| 01800000001 | COUNTERMAN | Test Counter       | Test Paribahan |
