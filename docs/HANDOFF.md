# Handoff — where the project stands (2026-12-17)

Start a new Claude Code session in this folder with: **"Read docs/HANDOFF.md and continue."**

## What this is
A multi-tenant bus fleet ticketing system for Bangladeshi intercity bus operators. The current goal is an MVP demo slice.
- Background: `bus-fleet-ticketing-context.md`
- Design (Revision 2): `docs/superpowers/specs/2026-12-16-mvp-demo-slice-design.md`

## Branches
| Branch | State |
|---|---|
| `master` | Plan 1 (backend core) is finished and merged. The suite passed with 119 tests, 0 failures. Plan: `docs/superpowers/plans/2026-12-16-backend-core.md`. |
| `prototype-web` | The clickable React prototype in `web/`. It builds, and every screen loaded with no browser errors for owner, manager and counterman. **Not merged to master — ask the owner first.** |

There is no git remote. Leftover folders `.worktrees/backend-core` and `.worktrees/proto-selling` are git-ignored and can be deleted.

## Direction (decided by the owner)
- **Counter staff:** a web app on a PC at each counter, with a USB 80 mm printer through the browser print dialog. The Android app comes later.
- **One React app** (`web/`) for every role: counter, owner dashboard and Setup.
- **Process:** prototype first, then adjust the features with the owner, then build or adjust the backend.
- **Multi-agent:** work is done by parallel agents, each in its own worktree. Briefs are in `.superpowers/proto/` (git-ignored; copy that folder when moving PCs).

## Prototype modules (`web/`)
1. **Selling.**
2. **Tickets:** find, cancel, reprint, departure sheet.
3. **Cash closing.**
4. **Owner dashboard.**
5. **Setup:** routes, stops and fares; seat layouts, buses and schedule; operator, counters, staff, crew and policy.

Where things live:
- **Index:** `web/PROTOTYPE-NOTES.md`; each feature's details are in `web/src/features/*/NOTES.md`.
- **Fakes:** `web/src/api/fake/` (each shows a DemoBadge on screen).
- **Setup data:** a localStorage fake store, `web/src/api/fake/setup/` (`STORE_VERSION` 3).

**Owner decisions on all 18 open questions: `web/PROTOTYPE-DECISIONS.md` (binding).**

## How to run
1. **Requirements:** JDK 25, Node 26, Docker Desktop and Chrome (headless screenshots use puppeteer-core with the installed Chrome).
2. **Database:** `docker compose up -d` in the repo root starts PostgreSQL 16 on 5432.
3. **Backend:** in `backend/`, set `JAVA_HOME` to the JDK 25 folder, then:
   - **First time on a new database:** `./gradlew bootRun --args='--spring.profiles.active=dev,reset-demo'`. It seeds the demo and exits.
   - **To run the API:** `./gradlew bootRun --args='--spring.profiles.active=dev'` starts it on http://localhost:8080.
4. **Web:** in `web/`, run `npm install`, then `npx vite --port 5173`. Open http://localhost:5173 (use `localhost`, not 127.0.0.1).

Logins (password `demo1234`):

| Role | Phone |
|---|---|
| Owner | 01700000001 |
| Manager | 01700000002 |
| Counterman, Dhaka | 01700000003 |
| Counterman, Cumilla | 01700000004 |

Note: on 2026-12-16 the PC ran low on memory and the dev servers were stopped. Close heavy apps before running both.

## Next steps
1. **Owner review:** the owner clicks through the prototype and gives feedback; adjust the prototype.
   - Not yet checked by clicking: the dialogs, the multi-seat sale, the double-deck layout and the departure sheet with crew.
2. **Plan 2 (backend):** write it with the writing-plans skill, then execute it with subagents. It covers everything the prototype fakes (list below).
3. **Plan 3:** harden the prototype into tested code (Vitest/RTL/MSW and Playwright), then merge to master — ask first.
4. **Then:** a real printer check, hosting, and the Android app.

## Backend work for Plan 2 (collected from the prototype NOTES)
- **Setup endpoints for the whole Setup module:**
  - operator, counters, staff, crew, policy
  - stops, routes (with return route), fares per coach type
  - fare periods and fare lookup by date
  - layouts (decks, berths), buses
  - schedules (coach type, default crew) with a 7-day preview showing overlap and bus-location warnings
  - trip generation from schedules; the per-day crew override `PUT /api/v1/trips/{id}/crew`
- **Versioning (decision 1):** sold tickets keep their fare, stops and seat after setup edits.
- **Coach types:** 5 types (the DB `bus_type` has only AC/NON_AC today).
- **Atomic multi-seat sale** (decision 15). Today the prototype pre-checks holds; a rollback cancel may not refund 100%.
- **Login:** blocked when the counterman's counter is inactive (decision 13).
- **Manager:** read-only in Setup, enforced on the server (decision 11).
- **Dashboard:**
  - a single endpoint plus SSE (it makes about 28 requests every 5 s today)
  - totals by `sold_at` and refund time, matching Cash (decision 18)
- **Cash:** shortfall tolerance (default 0) and a note on the closing; the closing record gets a counter name; no 1970 period start before the first close.
- **Small additions:** a fare quote before sale, a refund quote and cancellation policy, "who am I", operator and counters lists, an SMS list.
- **Ticket fields:**
  - ticket number and sale time on departure-sheet lines
  - refund info on cancelled tickets
  - recovering a lost hold's allocationId
  - non-exact ticket lookup
- **Before hosting:**
  - check the JWT secret length
  - revoke the whole refresh-token family on reuse
  - hide PII in fake SMS logs
  - composite tenant FKs
  - the sweeper vs allocate deadlock (40P01)

## Conventions
- **Commits** end with a blank line, then `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Never commit** `.claude/`, `.superpowers/` or `node_modules`.
- **Ask before merging or pushing.**
- **UI:** Bangla first with an English toggle; money in poisha; times in Asia/Dhaka.
