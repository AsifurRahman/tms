# setup-network — routes, stops and fares (prototype)

All data comes from the fake setup store (`src/api/fake/setup/network.ts`, localStorage). Nothing is sent to the server; selling still uses the server's DemoSeeder route and fares.

## Screens

### `/setup/routes?route=<id|new>` — Routes and stops
- Route list: name, origin → destination, stop count, total travel time (h:mm), active pill, link to the route's fares. Inactive routes are greyed.
- Clicking a row (or "New route") opens the editor under the list (`?route=` keeps it in the URL).
- Editor:
  - Route name in Bangla and English, "fill name from stops" helper (first – last stop).
  - Ordered stops: Bangla + English name, minutes from the first stop, running time (h:mm) and leg time from the previous stop. Add, remove (min. 2), move up/down.
  - Stop names are reusable: both name boxes suggest stops already used on any route (`listStopNames`); picking one fills the other language.
  - Live validation: first stop is minute 0, each stop later than the previous one, no duplicate stop; after "Save", missing names are flagged too. Store errors (duplicate route name, etc.) appear on the field.
  - Example timeline: "if it departs at 07:00" → each stop's clock time, with "+1 day" for overnight routes.
  - Active toggle when creating; existing routes use Activate / Deactivate (confirm) and Delete (confirm; refused with IN_USE when a trip schedule uses the route — the message says to deactivate instead).
  - Unsaved-changes marker, Discard, and a confirm before leaving a route with unsaved edits.
  - When the stops of an existing route change: a note that fares are stored by stop position, and (if trip schedules use the route) a warning that tickets already sold may no longer match — see open questions.

### `/setup/fares?route=&type=` — Fare matrix
- Route picker (inactive routes labelled) + coach-type tabs (Non-AC / AC) with the number of fares per type; link back to edit the route's stops.
- Matrix: rows = boarding stop, columns = dropping stop, only cells with from < to. Amounts in taka (Bangla digits accepted). Empty cell shows "not sold".
- Keyboard: arrow keys move between cells (left/right when the caret is at the edge or the value is selected), Tab works, Enter saves, Esc undoes the cell.
- Changed cells are highlighted amber; invalid amounts red (Save is blocked); counts of priced / changed / invalid cells; Save and Discard; confirm before switching route/type with unsaved changes.
- Copy from another coach type with +x% (default +40% when filling AC from Non-AC), optional rounding to 10 taka, with a preview of the longest segment. It only fills the matrix; the user still saves.
- Sanity check: a cell is marked ▲ and listed when a longer segment is cheaper than a shorter segment inside it (e.g. Dhaka → Feni cheaper than Cumilla → Feni).

## Backend endpoints these screens need (proposed, as in `network.ts`)
| Screen action | Endpoint |
|---|---|
| Route list | `GET /api/v1/setup/routes` (with stops) |
| Create route | `POST /api/v1/setup/routes` (name, nameBn, active, stops[]) |
| Save route | `PUT /api/v1/setup/routes/{id}` (replace name + stops) |
| Activate / deactivate | `PATCH /api/v1/setup/routes/{id}` `{active}` |
| Delete | `DELETE /api/v1/setup/routes/{id}` (409 IN_USE when a schedule/trip uses it) |
| Stop name suggestions | `GET /api/v1/setup/stops` |
| "Trips run on this route" warning | schedule list (`GET /api/v1/setup/schedules`) or better a `usage` count on the route (schedules, future trips, sold tickets) |
| Fare matrix | `GET /api/v1/setup/routes/{id}/fares` (all types, for tab counts and copy) |
| Save matrix | `PUT /api/v1/setup/routes/{id}/fares/{busType}` (replace whole matrix) |

DB changes implied: `route.name_bn`, `route.active`, `route_stop.stop_name_bn` (or a separate `stop` table so names are shared and counters can point at a stop id).

## Open questions for the user
1. **Changing stops of a route that already has sold tickets / generated trips**: refuse, allow only adding stops at the end, or version the route (old trips keep the old stops)? The prototype only warns.
2. Fares are keyed by stop position (`fromSeq`/`toSeq`). When stops are reordered or one is removed in the middle, fares silently shift. Should the backend key fares by stop id instead, or clear the matrix when stops change?
3. Coach types: only AC and Non-AC exist (`BusType`). Do you need sleeper, business class, or AC "economy/business" with separate fares?
4. Are stops shared across routes (one "Cumilla" with one Bangla name and one counter) or per route? The prototype treats names as reusable text.
5. Should fares support time-of-year changes (Eid fares) or an effective-from date?
6. Should return-direction routes (Chattogram → Dhaka) be created automatically by reversing a route (and mirroring its fares)?

## Shared foundation changes needed
- None required. Nice to have:
  - `BusType` beyond AC / NON_AC if question 3 says so (then `setupSharedStrings.busType_*` and the tabs, `BUS_TYPES` in `util.ts`).
  - A route `usage` summary in the store (schedules, future trips, sold tickets) so the stop-change warning can be precise; today it counts trip schedules from `listSchedules`.
  - `NumberField`/`TextField` accepting Bangla digits (handled locally here with `asciiDigits`).
