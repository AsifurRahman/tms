# Selling: prototype notes

## Screens built
- `/counter` Today's trips (`pages/TripsPage.tsx`): sorted by departure at my counter's stop (Dhaka time), route, bus, coach type, seats free / sold of total, status. Trips that departed (or already left my stop) are dimmed; the next departing one is highlighted and focused on load. Up/Down arrows move, Enter/click opens. Refreshes every 30 s.
- `/counter/trips/:tripId?from=&to=` Trip screen (`pages/TripPage.tsx`):
  - Boarding / dropping pickers (stop name + time at that stop). Default: my counter's stop to the last stop; written into the URL (`replace`). Changing the segment releases my holds on the old segment.
  - Fare for the segment (fake, see below). Link to the departure sheet (`to.departureSheet`).
  - Seat map (`components/SeatMapView.tsx`): 2+2 with aisle, rows A-J, door + driver at the front, FREE / HELD_BY_ME / HELD / SOLD with distinct colour + icon, legend with counts, "updated hh:mm". Polls every 5 s; refetched after every hold / release / sale.
  - Hold: click a free seat, or type the seat number (Bangla digits OK, `F2` jumps to the field) + Enter. Focus then goes to the passenger name. Clicking my held seat releases it.
  - Multi-seat: hold several seats; one sale per seat with the same passenger name/phone, sold one after another. Total = fare x seats.
  - Passenger panel: name (required), phone (optional; Bangla digits, spaces, +88 accepted, normalised to 01XXXXXXXXX), total, hold countdown (red under 1 min). Enter = sell, Esc = release all, tab order name -> phone -> Sell -> Release.
  - After one successful sale: navigate to `to.ticketPrint(id, {auto: true})`. After a multi-seat sale (or a partial one): a dialog listing ticket no / seat / fare with a Print link per ticket (opens the print view in a new tab).
  - Errors (SEAT_TAKEN, HOLD_NOT_ACTIVE, SALES_CLOSED, ...) shown via `useErrorMessage()`; seat map refetched. Sales closed (trip not SCHEDULED, or bus left the boarding stop) shows a banner and disables holding.
  - Holds are kept in `sessionStorage` per trip (`useHolds.ts`) so a page reload can still sell/release them; dropped when expired on the clock or when a fresh seat map no longer shows the seat as HELD_BY_ME.

## Fakes
- `fakeSegmentFare(busType, fromSeq, toSeq)` in `src/api/fake/selling.ts`: demo fare table copied from DemoSeeder. Stands in for: `GET /api/v1/trips/{id}/fare?fromSeq=&toSeq=` (proposed; or a `fares` list on `GET /api/v1/trips/{id}`). DemoBadge next to fare and total. (Not re-exported from `fake/index.ts`, imported directly, since index.ts is shared.)
- Departure time "from <my stop>" on the trips list uses `useSessionInfo().counterStopName` (fake counter list) matched against `TripDetail.stops[].name`; DemoBadge shown there.

## Backend gaps / awkward spots
- No fare before the sale: the fare is computed only inside `POST /api/v1/tickets`. The counter must show it before taking money.
- Seat map `HELD_BY_ME` carries no `allocationId`. If the browser loses its local record (other tab, other PC with the same login, cleared storage), the hold can be neither sold nor released until it expires (5 min); selling directly with tripId+seatNo then fails with SEAT_TAKEN against your own hold. Proposal: include `allocationId` + `expiresAt` for HELD_BY_ME entries, or `GET /api/v1/holds/mine?tripId=`.
- `GET /api/v1/trips` has only the origin departure time; a counter in the middle of the route (Cumilla) needs the time at its stop, so the list does one `GET /api/v1/trips/{id}` per trip. Proposal: `departsAtMyStop` (or `stops`) in TripSummary, and filter/sort by my counter.
- `TripSummary.seatsSold` is whole-trip; with segment resale a "free from my stop" count would be more useful.
- No multi-seat sale endpoint: N seats = N POST calls; a failure halfway leaves a partial sale (the UI reports "x of y sold"). Proposal: `POST /api/v1/tickets/batch` (all or nothing) or a booking with several seats.
- No way to extend a hold.

## Open questions for the user
- Multi-seat sale: one passenger name for all seats (current), or a name per seat? One printed ticket per seat (current) or one combined ticket?
- Should the trips list show only trips that stop at my counter, and hide trips that already left my stop?
- Should the counterman be able to sell from a stop other than their own counter's stop (currently allowed: boarding picker is free)?
- Hold time 5 minutes: enough at a busy counter, or should the hold be extended while the form is being filled?

## Adjustments after the owner decisions
- **Multi-seat sale is all or nothing (15)**. The backend sells one seat per call, so the batch is simulated in `TripPage.tsx`: (1) before selling, re-read the seat map and check that every held seat is still HELD_BY_ME and its hold has more than 3 s left; if one is not, **nothing is sold** and a dialog names the failed seat(s), says no money should be taken, lists the seats still held and asks the counterman to pick another seat; the lost holds are dropped, the others stay. (2) If a sale still fails mid-batch (a race), the tickets already sold in this batch are cancelled again (`POST /tickets/{id}/cancel`) and the dialog says which seats were rolled back; a cancel that fails is shown as a warning to fix by hand. Single-seat sales skip the pre-check (speed).
- **Backend gap**: a single atomic multi-seat sale endpoint is needed (`POST /api/v1/tickets/batch` with all allocationIds, one transaction, one SEAT_TAKEN/HOLD_NOT_ACTIVE naming the seat). The rollback above is only a stand-in: cancel applies the refund policy (not necessarily 100%), writes refund/cash records and audit rows, and sends SMS for tickets that never really existed.

## Known prototype limitation (controller note)
If a multi-seat sale still fails after the pre-check (a seat taken in the same instant), the tickets already sold in that
batch are cancelled through the normal cancel endpoint, which applies the refund policy, so the refund may not be 100%.
The backend fix is the atomic multi-seat sale endpoint (decision 15): one transaction, nothing sold if any seat fails.
