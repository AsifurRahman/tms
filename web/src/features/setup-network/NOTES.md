# setup-network — routes, stops, fares, fare periods (prototype)

All data comes from the fake setup store (`src/api/fake/setup/network.ts`, localStorage). Nothing is sent to the server; selling still uses the server's DemoSeeder route and fares. Follows `web/PROTOTYPE-DECISIONS.md` (1, 3, 5, 7, 8, 9, 11). Manager is view only: every edit control is hidden or disabled via `useCanEditSetup()`.

## Screens

### `/setup/routes?route=<id|new>&tab=stops` — Routes and Stop list (two tabs)
- **Routes tab**: list (name + "return" tag, origin → destination, stops, total time, active, link to fares). Row click / "New route" opens the editor under the list.
- **Editor**: names (bn/en), ordered stops, minutes from origin, running and leg time, example timeline, activate / deactivate / delete, unsaved-change guards.
  - Each stop is chosen with a **searchable stop picker** (dialog with search over the shared list, stops already on the route are disabled, inline "add new stop" creates it in the shared list and picks it). The route stores `stopId` and copies name/nameBn.
  - Note on edit (decision 1): tickets already sold keep their fare and stops; changes apply to new sales.
  - **Return route** (decision 9): after saving a *new* route a dialog offers "Create return route"; the same action sits in the editor header of any route without one (hidden once a return exists). Stops reversed, minutes mirrored (total − minutes), name reversed ("Chattogram - Dhaka"), `returnOfRouteId` set; optional checkbox copies all fares mirrored (A→B becomes B→A, normal and period). The new route opens for editing.
- **Stop list tab** (decision 8): CRUD for `SetupStop` (name, nameBn, active; unique name). Shows how many routes and counters use each stop. Delete is disabled while used (store also refuses with 409 IN_USE) — deactivate instead; inactive stops cannot be picked on new routes but stay on existing ones. Renaming propagates to route stops and counters (counters refer by `stopName`). `listStopNames` (used by the counters page) now returns active stops of this list.

### `/setup/fares?route=&type=&period=` — Fare matrix
- Pickers: route, **fare table** (Normal fares or a special period), **coach type tabs for all 5 `CoachType`s** with fare counts for the chosen table.
- Matrix per stop pair (decision 7): same keyboard handling as before. In a **period** table cells without a period fare show the normal fare greyed as placeholder ("uses normal fare"); the sanity check uses the effective fare. The copy button becomes "Fill as ±% of normal" (also: copy from other coach types of the same period).
- "Copy from another table +x%": any other coach type (suggested +40% going up the ladder NON_AC < AC < BUSINESS < SLEEPER < DOUBLE_DECK, −30% going down; +30% of normal for periods), optional rounding to 10 taka. Fills the draft only.
- Save note (decision 1): sold tickets keep the fare they were sold at.
- **Fare on a date** checker: date + from/to stop + the selected coach type → the fare that applies and whether it is normal or from a period (`fareFor`).
- **Special fare periods** panel: list, add/edit modal (name, bn name, from/to with to ≥ from validation, active), activate/deactivate, delete (removes the period's fares, confirm), "Set fares" opens the matrix for the period. Overlapping *active* periods get a warning badge and a warning in the modal (not blocked; on a day with several, the later-starting period wins).

## Store functions (and the endpoint each stands in for)
| Function | Endpoint (proposed) |
|---|---|
| `listRoutes/getRoute/createRoute/updateRoute/setRouteActive/deleteRoute` | `/api/v1/setup/routes[/{id}]` (PUT versions the route) |
| `createReturnRoute(routeId, {copyFares})`, `findReturnRoute` | `POST /api/v1/setup/routes/{id}/return-route` |
| `listStops/createStop/updateStop/setStopActive/deleteStop/getStopUsage`, `listStopNames` | `/api/v1/setup/stops[/{id}]` (+ usage counts; DELETE 409 IN_USE) |
| `listFarePeriods/createFarePeriod/updateFarePeriod/setFarePeriodActive/deleteFarePeriod` | `/api/v1/setup/fare-periods[/{id}]` |
| `listFares(routeId, coachType?)` | `GET /api/v1/setup/routes/{id}/fares` (normal + period fares, `periodId` null = normal) |
| `saveFares(routeId, coachType, cells, periodId)` | `PUT /api/v1/setup/routes/{id}/fares/{coachType}?periodId=` (replace one whole matrix) |
| `fareFor(routeId, coachType, fromSeq, toSeq, date)` | `GET /api/v1/fares/lookup?...&date=` — the SELLING path must use the same rule |

`fareFor` rule: active periods whose from ≤ date ≤ to and that have a fare for the segment; the latest-starting wins; else the normal fare; else "no fare" (cannot be sold). Dates are Asia/Dhaka calendar dates.

DB changes implied: `stop` table (route_stop.stop_id FK, counter.stop_id), `route.name_bn/active/return_of_route_id`, `fare_period`, `fare.bus_type` widened to 5 coach types, `fare.period_id`.

## Versioning gap (decision 1)
The prototype has no sold tickets, so "old tickets keep their fare/stops" is only a note. The backend needs: versioned routes (route + route_stop snapshot per version, trips/tickets reference a version), fares with `valid_from` / version so a ticket stores the amount at sale (it already stores the price; stops and segment indexes must also be snapshotted), and seat layouts versioned the same way. Fares are keyed by stop *position* (`fromSeq/toSeq`); with versioned routes this is safe per version, but while editing, reordering stops silently shifts fares in the prototype (a note says to re-check). Better: key fares by stop id.

Other gaps: the stop-change warning only counts trip schedules (`listSchedules`); `GET /routes/{id}/usage` (schedules, future trips, sold tickets) would make it precise. Returning a mirrored fare is a one-time copy (no link between the two routes' fares). Overlap of periods is a warning only; confirm whether it should be blocked.

## Open questions
1. Should overlapping active fare periods be blocked, or is "latest start wins" fine?
2. Should period fares be set for every segment, or is falling back to the normal fare for empty cells the intended behaviour (prototype assumes the fallback)?
3. Does a return route share its stops' minutes exactly mirrored, or do owners usually enter different return times (editable after creation either way)?

## Shared foundation changes needed
- `routes.ts`: `to.setupFares(routeId, busType?: 'AC' | 'NON_AC')` should accept `CoachType`; no path for the stop list (it lives at `/setup/routes?tab=stops`). A `to.setupStops()` helper would be nice.
- `storage.ts` `setupQk` has no keys for stop usage / fare lookup (local keys under `['setup', ...]` are used).
- `setup-shared` `Field`s have no date input (local `<input type="date">` used).
