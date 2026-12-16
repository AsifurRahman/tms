# setup-fleet — seat layouts, buses, trip schedule (prototype)

All screens use the FAKE setup store (`src/api/fake/setup/fleet.ts`, localStorage). Nothing reaches the server.
Adjusted to the owner decisions in `web/PROTOTYPE-DECISIONS.md` (1, 2, 3, 4, 6, 10, 11).

## Access (decision 11)
`useCanEditSetup()` is false for MANAGER: no add/edit/delete/activate buttons, rows are not clickable, the layout designer opens read-only
(no template/toolbar/save). Exception (decision 6): a manager may use "Change crew" on one trip in the 7-day preview.

## Screens

| Screen | What it does | Store calls | Backend endpoint it would need (proposed) |
|--------|--------------|-------------|-------------------------------------------|
| `/setup/layouts` | List: thumbnail per deck (berths drawn indigo/long), name, pattern (2+2, 2+1, "last row 5", "two decks", "berths"), seat count, buses using it; delete with confirm (blocked when a bus uses it). | `listLayouts`, `listBuses`, `deleteLayout` | `GET /api/v1/setup/layouts`, `DELETE /api/v1/setup/layouts/{id}` (409 IN_USE) |
| `/setup/layouts?layout=new` / `?layout=<id>` | Designer. Templates: 2+2 chair, 2+1 Business (30 seats), 1+1 sleeper, 1+2 sleeper (berths, one deck), Double-deck sleeper (1+2 berths on lower + upper deck). "Two decks" switch + lower/upper deck tabs. Click a cell: seat -> berth (long) -> aisle -> empty -> seat (a seat can also be put in an aisle cell). Edit-numbers mode, +/- rows and columns (apply to both decks), renumber. Note on the edit screen: changes apply to buses/trips with no sold tickets, sold tickets keep their seat (decision 1); a layout used by buses stays editable with an extra warning naming the buses. | `createLayout`, `updateLayout`, `generateSeats` | `POST/PUT /api/v1/setup/layouts[/{id}]` (backend: versioned layouts) |
| `/setup/buses` | Table + add/edit modal. Coach type is one of the 5 `CoachType`s (badge colours per type). Hint if a double-deck sleeper gets a one-deck layout. Deactivate with confirm. The store refuses to change a bus's coach type while a schedule of another type uses it. | `listBuses`, `listLayouts`, `listSchedules`, `createBus`, `updateBus`, `setBusActive` | `GET/POST /api/v1/setup/buses`, `PUT/PATCH .../{id}` |
| `/setup/schedule` | Table (departs -> arrives, route, days, bus + coach type, default crew, active). Modal: route, time, days, **coach type** (required), **bus** (only active buses of that type; store rejects a mismatch), **default driver / supervisor** (active crew of the right role from `load('crew')`, optional). Preview (next 7 days, grouped by day) shows per trip: bus, crew (indigo "changed for this day" tag when overridden) and a "Change crew" button (dialog: driver, supervisor, "back to default"), a red **conflict** (same bus overlapping, also across midnight) and a yellow **location warning**. | `listSchedules`, `listRoutes`, `listBuses`, `listFleetCrew`, `createSchedule`, `updateSchedule`, `setScheduleActive`, `deleteSchedule`, `previewTrips`, `saveTripCrewOverride` | `GET/POST /api/v1/setup/schedules`, `PUT/PATCH/DELETE .../{id}`, `GET /api/v1/setup/schedules/preview?from=&days=` (each trip: `busConflict`, `locationWarning {busIsAt, tripStartsAt}`, `driverId`, `supervisorId`, `crewOverridden`), `GET /api/v1/setup/crew`, `PUT /api/v1/trips/{id}/crew` (one day's crew swap; manager allowed) |

## Decisions applied

- **Seat numbers (4):** lower or only deck `A1, A2…` (row letter + position). Upper deck of a double-deck layout: same pattern with a **U** in front, `UA1, UA2…` (max 4 characters, so rows A-Z with up to 99 per row). Numbers must be unique across both decks; custom numbers still allowed.
- **Validation per deck:** the store checks one seat per cell *per deck*, seat deck <= layout decks, `kind` SEAT/BERTH, unique numbers over the whole layout. `LayoutSeat.deck` and `.kind` are always written.
- **Bus location (2):** `previewTrips` follows each bus through time over the whole window (it also generates the 7 days before `from`, so the first trips have a predecessor). The previous trip ends at its route's LAST stop; if the next trip starts at a different stop (compared by `stopId`, else name) the trip gets `locationWarning`. The text suggests "add a return trip A -> B, or assign another bus". `busConflict` (overlap) is now computed on one timeline across days. In the demo seed every bus runs only Dhaka -> Chattogram, so Bus 1's 22:00 departure (and every later trip of each bus) shows the warning; add a Chattogram -> Dhaka route + schedule to see it clear.
- **Crew (6):** defaults on the schedule; one-day swap stored in `tripCrew` (`TripCrewOverride`), removed again when set back to the defaults; deleting a schedule drops its overrides.
- **Coach type on the schedule (10):** `TripSchedule.coachType` required; the form filters buses by it. The fare table of that type applies (network screens).

## Open questions

1. A minimum turnaround/rest time between a bus's arrival and its next departure is not modelled (only location).
2. Bus location before the first generated trip is unknown; in the backend the bus's last real trip should seed it.
3. Should a bus's coach type be changeable at all once schedules use it? (The prototype refuses it while a schedule of another type uses the bus.)

## Shared foundation changes needed

- `SeatLayout` cannot store a seat in the aisle column with `aisleAfterCol`; worked around in `lib/layoutGrid.ts` (such layouts are saved full-width with `aisleAfterCol = 0`; on load an inner mostly-empty column is treated as the aisle). The designer allows seats in the aisle column. Better: store the physical grid with a per-cell kind.
- The crew list is read with `load('crew')` in `fleet.ts` (`listFleetCrew`, query key `setupQk.crew()`); the org agent's crew screen can export its own `listCrew` without clashing.
- `deleteLayout` IN_USE check is by bus only; the real backend should also version layouts when tickets exist (decision 1).
