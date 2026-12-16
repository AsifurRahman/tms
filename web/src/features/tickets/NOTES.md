# Tickets feature notes

## Screens built

- `/counter/tickets/:ticketId/print?auto=1` — 80mm receipt. Real `GET /tickets/{id}` + `GET /trips/{id}` (Bangla stop names, bus, coach type). Always Bangla on paper (Bangla digits for date/time/fare; ticket no, seat, bus reg and phone stay ASCII). Shows a big "বাতিল" box when the ticket is cancelled. `?auto=1` prints once after data + fonts are ready, then removes the flag (a reload does not print again). Toolbar: Print, Back to trip, New sale, Find ticket.
  - `@page { size: 80mm <measured>mm; margin: 3mm }`. `size: 80mm auto` is not valid CSS (Chrome ignores it and falls back to the printer's paper), so the page height is set from the measured receipt height. Checked with headless Chrome print-to-PDF: one page, 80mm wide, about 126mm long, no app header.
- `/counter/tickets?no=` — find by number. Accepts lower case, Bangla digits, spaces, a missing dash, missing zeros, and digits only (`12` → `DP-000012`, prefix from a fake). Shows status, passenger, journey (Bangla stops), departure, bus, trip, fare, sold at, selling counter. Actions: Reprint (print view with auto print), Cancel, Open trip, Departure sheet.
- Cancel panel (on the find page) — time left before the boarding stop, the band table with the applying band marked, fare / deducted / refund (floored to whole taka), optional reason (max 200, counter), Confirm → real `POST /tickets/{id}/cancel`. Shows the real refund; if it differs from the quote it says so. ALREADY_CANCELLED / TRIP_DEPARTED show the mapped error and refresh the ticket; a departed ticket has no Cancel button. After cancel: invalidates ticket, seat map, departure sheet, cash position, trips.
- `/counter/trips/:tripId/departure-sheet` — A4 (`@page { size: A4; margin: 12mm }`, checked: PDF is A4). Header: operator, route (Bangla), departure, bus + coach type, driver, supervisor, seats with passengers / total, printed-at (server time). Table by seat (seat repeated in grey for a second segment on the same seat), totals by counter + grand total, empty seat-segments with a one-line explanation, boarding/dropping count per stop, two signature lines (counter, supervisor). Print refetches first so the lines and the printed-at time are current.

## Fakes (`src/api/fake/tickets.ts`)

- `fakeRefundQuote(ticket)` — stands in for `GET /api/v1/tickets/{id}/refund-quote` (proposed). Same arithmetic as `RefundPolicy.refundFor` (truncated minutes, first matching band, floor to 100 poisha).
- `FAKE_REFUND_BANDS` — stands in for `GET /api/v1/cancellation-policy` (proposed). Used for the quote, the band table and the cancellation terms printed on the ticket footer.
- `fakeTicketPrefix(tenantId)` — stands in for `GET /api/v1/me` (proposed, add `ticketPrefix`). Lets the counterman type digits only.
- Also uses the shared fakes: operator name (Bangla, on both print views) and the counter list (Bangla counter names matched by the English `counterName`).

## Backend gaps and awkward spots

- No refund quote endpoint (faked client side; the quote can drift from the server if the policy changes).
- No cancellation policy endpoint, so the ticket footer terms are hard-coded per demo seed.
- `Ticket` lacks: operator name, bus registration/type, Bangla stop names, ticket's trip departure; the print view needs a second call (`GET /trips/{id}`). A `TicketPrintView` (or adding these fields) would save a round trip right after a sale.
- `Ticket` has no "sold by" user name and no refund info; a cancelled ticket cannot show how much was refunded, by whom or when. Suggest `GET /tickets/{id}` include `refund {amountPoisha, percent, createdAt, counterName}` when cancelled.
- `DepartureSheetLine` has no `ticketNo` (and no ticket id) — the sheet cannot show ticket numbers (the brief asked for that column; left out rather than faked). Also no `fromSeq/toSeq` (per-stop counts are matched by English stop name) and no Bangla stop/counter/route names, no bus type.
- Counter names are English only everywhere (`counterName`); Bangla comes from the fake counter list.
- `GET /tickets?ticketNo=` is exact and case-sensitive (`dp-000001` → 404); the client normalizes. The server could accept case-insensitive / unpadded numbers.
- Departure sheet: stop departure times past midnight show only the time (Cumilla 12:15 AM is the next day); fine on paper but worth a date when a trip crosses midnight.

## Open questions for the user

- Should the passenger's phone be printed in full on the ticket, or masked (e.g. 017•••••678)?
- Should a reprint be marked "REPRINT / প্রতিলিপি" (with a count) to discourage duplicate tickets? Needs a backend reprint log.
- Cancellation terms text on the ticket: is the policy wording OK, and should it come from the operator's settings?
- Departure sheet: do supervisors want a seat-map style layout instead of a list, and should it include ticket numbers (needs backend)?
- 58mm printers: add a 58mm variant now, or only when an operator has one?

## Shared foundation changes needed

- None required. Possible: export `fakeTicketPrefix` from `api/fake/index.ts` (not done; imported directly).

## Adjustments after the owner decisions
- **Driver and supervisor on the departure sheet (6)**: `crew.ts` (`crewForTrip`) reads the setup store (`load('crew'|'schedules'|'tripCrew')`). The trip (from the backend) is matched to a setup schedule by route name + departure time (Asia/Dhaka HH:mm) + weekday; the crew is that date's one-day swap (`tripCrew`) else the schedule default; names print in Bangla. No match -> the backend's `driverName/supervisorName` if present, else blank lines to fill by hand. DemoBadge (screen only) next to the faked names. Stands in for: crew on the trip itself (`GET /api/v1/trips/{id}/departure-sheet` already has driverName/supervisorName but nothing fills them); a real trip generated from a schedule would carry its crew.
- Awkward: matching by route name + time is fragile (renamed route or changed time unmatches old trips).
