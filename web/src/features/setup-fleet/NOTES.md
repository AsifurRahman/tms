# setup-fleet — seat layouts, buses, trip schedule (prototype)

All three screens use the FAKE setup store (`src/api/fake/setup/fleet.ts`, localStorage). Nothing reaches the server.

## Screens

| Screen | What it does | Store calls | Backend endpoint it would need (proposed) |
|--------|--------------|-------------|-------------------------------------------|
| `/setup/layouts` | List of layouts: mini seat-plan thumbnail, name, pattern (2+2, 2+1, "last row 5"), seat count, how many buses use it; delete with confirm (blocked when a bus uses it, store IN_USE error shown otherwise). | `listLayouts`, `listBuses`, `deleteLayout` | `GET /api/v1/setup/layouts`, `DELETE /api/v1/setup/layouts/{id}` (409 IN_USE) |
| `/setup/layouts?layout=new` / `?layout=<id>` | Designer. Left: name, template (2+2 chair, 2+1 business, 1+1 sleeper), rows, "seat in the aisle on the last row" (5 on a 2+2). Template changes apply right away until the grid is edited by hand; afterwards "Apply template" asks first. Right: grid seen from above with door (front-left) and driver (front-right). Mode "seat / aisle / empty": click a cell to cycle. Mode "edit seat numbers": seats become inputs; duplicates/invalid numbers are marked red. Auto-numbering A1, A2… per row (custom numbers survive), "Renumber", ± row (keeps a back bench at the back), ± column. Live seat count + pattern. Warning when buses use the layout. | `createLayout`, `updateLayout`, `generateSeats` (templates) | `POST /api/v1/setup/layouts`, `PUT /api/v1/setup/layouts/{id}` |
| `/setup/buses` | Table: name, registration no, coach type (AC / Non-AC badge), layout (link to designer) + seat count, number of schedules (link), active. Add/edit modal (name, registration, coach type, layout + "create a new layout" link, active). Deactivate with confirm (says how many active schedules stop generating trips); activate in one click. Row click = edit. | `listBuses`, `listLayouts`, `listSchedules`, `createBus`, `updateBus`, `setBusActive` | `GET/POST /api/v1/setup/buses`, `PUT/PATCH /api/v1/setup/buses/{id}` |
| `/setup/schedule` | Table of recurring schedules: departs → arrives (Bangla "সকাল ৭:০০" style), route, days (BD week order Sat…Fri, "every day" badge), bus + coach type, active; edit / deactivate (confirm) / activate / delete (confirm). Modal: route, departure time (shows arrival at the last stop and total time), day chips with "every day / all but Friday / none", coach-type filter for the bus list, bus, active; warns (does not block) when the same bus is on another schedule at an overlapping time, overnight trips included. Preview: the next 7 days (from today, Dhaka) grouped by day with trip count and a total conflicts badge; each trip shows time, route, bus, reg no, coach type, arrival; conflicts are red with "same bus is also on the 07:00 … trip". Click a trip to edit its schedule. | `listSchedules`, `listRoutes` (read-only, network store), `listBuses`, `createSchedule`, `updateSchedule`, `setScheduleActive`, `deleteSchedule`, `previewTrips`, `isoDayOfWeek` | `GET/POST /api/v1/setup/schedules`, `PUT/PATCH/DELETE .../{id}`, `GET .../schedules/preview?from=&days=` (+ the trip generator job) |

Conflict rule in the preview: two trips of the same bus overlap if `start < otherEnd && otherStart < end`, where end = departure + the route's total travel minutes (last stop's `minutesFromOrigin`). Computed in the page over all 7 days (so a 22:00 overnight trip can clash with next morning's trip); the store's own `busConflict` (same-day only) is OR-ed in.

## Open questions for the user

1. **Coach type on the schedule**: `TripSchedule` has no coach type; it comes from the bus (the form only uses coach type to filter buses). Should a schedule fix the coach type (e.g. "this is the AC departure", any AC bus can run it) and the bus be assigned per day instead?
2. **Return trips / bus position**: the demo has one direction (Dhaka → Chattogram). Bus 1 runs 07:00 and again 22:00 from Dhaka although it is in Chattogram at 12:30. Should we model return routes and warn when a bus starts a trip from a stop it is not at? Also a minimum turnaround/rest time between trips?
3. **Sleeper coaches**: real sleepers often have two decks (upper/lower) and single/double berths. Is one deck enough for the first version?
4. **Changing a layout used by buses with tickets sold**: refuse, or create a new version for future trips only? (The designer only warns today.)
5. **Seat numbering convention**: A1…J4 per row (as DemoSeeder) or plain 1…40 numbers? Many operators print plain numbers; the designer allows both via "edit seat numbers".
6. Should a bus be deletable when it never ran a trip? (Only deactivate is offered.)
7. Crew (driver / supervisor / helper) per schedule or per trip — not in Setup yet.

## Shared foundation changes needed

- `SeatLayout` cannot store a seat **in** the aisle column (the "last row of 5") together with `aisleAfterCol`. Worked around locally (`lib/layoutGrid.ts`): such layouts are saved full-width with `aisleAfterCol = 0`, and on load an inner mostly-empty column is treated as the aisle. Better: store the physical grid with a per-cell kind (`seat | aisle | empty`, maybe `driver | door | toilet`), or `aisleCol` + allowing seats in it. Also needs `deck` for double-decker sleepers.
- `TripSchedule` might need `busType` (see question 1) and later crew ids.
- `previewTrips` only flags conflicts within the same day; it should also look at the previous day's overnight trips (the page does this locally).
- `deleteLayout` IN_USE check is by bus only; it should also refuse when past trips reference the layout's seats (real DB: `seat` rows referenced by tickets).
