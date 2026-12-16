# Dashboard feature notes

## Screens built
- `/dashboard` (OWNER, MANAGER), phone-first, two-column on desktop. Today / Yesterday switch (Dhaka dates).
  - Header: title, date, live indicator (pulsing dot, "updated N seconds ago", turns grey "paused" after 20 s without data or on error). Polls every 5 s (today only); changed numbers glow briefly.
  - Totals: gross sales (hero card) + tickets sold + trip count, refunds, net, occupancy % with bar.
  - Trips: time, route (Bangla stop names when loaded), bus, status, seats sold / capacity bar. Tap opens a drawer (bottom sheet on phone, side drawer on desktop, Esc closes) with per-counter chips and the read-only departure-sheet lines.
  - Sales by counter: taka bars + ticket counts; every known counter is listed, even with no sales.
  - Cash by counter: open-shift expected cash (sales/refunds since last close), closings for the day with expected/handed in/difference; short = red, over = amber, matched = green; corrections shown with the original difference struck through; mismatch count badge.
  - Sent SMS (DEMO): Bangla ticket SMS built from real departure-sheet lines, phone masked `017•••••678`.

## Data sources
Real: `GET /trips?date=`, `GET /trips/{id}/departure-sheet` (per trip), `GET /trips/{id}` (per trip, once, for Bangla stop names/stop times), `GET /cash/closings?date=`, `GET /cash/position?counterId=` (per counter, today only).
Counter ids come from the shared fake counter list (`fake/tenant.ts`).

## Fakes (`src/api/fake/dashboard.ts`)
- `fakeSentSms()` — stands in for `GET /api/v1/sms?date=` (proposed; rows of `sms_log`). Built from real sheet lines with a phone. Invented parts: ticket number (sheet lines have none; numbered `DP-00100N` in sheet order), send time (first time this browser saw the line; lines present on first load get spaced-out earlier times), boarding time uses the real stop time from trip detail. Text mirrors `TicketSmsListener.body()`.

## Round trips and unavailable numbers (drives the backend plan)
One dashboard refresh = **2 + 2·T + C requests** (T trips, C counters): trips + closings + T departure sheets + T trip details (once) + C cash positions, every 5 s. With 20 trips and 6 counters that is ~28 requests per poll per open dashboard.
- **Tickets sold / gross taka**: needs every trip's departure sheet (T calls). And it is "for today's trips", not "sold today": an advance sale for tomorrow is not counted today, a sale made yesterday for today's trip is. Lines have no `soldAt`.
- **Cancelled tickets vanish** from the departure sheet (only `SOLD` allocations), so "gross" is already net of cancelled fares; the count/amount of cancellations per day is not available.
- **Refunds**: only from `cash/position` per counter, and only for the *open shift* (since last closing), not for the calendar day. Not available at all for yesterday. So today's "net = gross - refunds" mixes a trip-based and a shift-based number (refunded tickets are subtracted twice). Labelled with a hint in the UI.
- **Sales by counter**: summed client-side from each sheet's `totalsByCounter`, matched to counters by English name (no counter id in `CounterTotal`).
- **Cash by counter**: one `cash/position` call per counter (no all-counters variant; ids only from a fake list). `CashClosing` has no counter name, no operator (who closed), and no sales/refund breakdown. `periodStart` is 1970 for never-closed counters (shown as "since start").
- **Occupancy**: `seatsSold` counts distinct seats, so a seat resold on two segments counts once; a seat-kilometre/segment occupancy is not available.
- **SMS**: not readable at all (only `sms_log` table). Ticket numbers are not on departure-sheet lines.
- **Route name** is English only in `TripSummary`; Bangla needs `GET /trips/{id}` per trip.
- Yesterday: no position/refunds per day; only closings.

## Proposed endpoint(s)
1. `GET /api/v1/dashboard?date=YYYY-MM-DD` (OWNER/MANAGER) → one payload:
   `{ date, totals: { ticketsSold, grossPoisha, cancelledCount, refundsPoisha, netPoisha, seatsSold, seatsTotal },
      byCounter: [{ counterId, name, nameBn, tickets, farePoisha, refundsPoisha }],
      trips: [{ id, departsAt, routeName, routeNameBn, busRegistrationNo, busType, status, seatsSold, seatsTotal, ticketsSold, farePoisha }],
      cash: [{ counterId, name, nameBn, openShift: { periodStart, salesPoisha, refundsPoisha, expectedPoisha }, closings: [CashClosing + closedBy + supersededBy] }] }`
   with day totals by **sale time** (`ticket.sold_at` / `refund.created_at` within the Dhaka day), plus trip occupancy for trips departing that day.
2. `GET /api/v1/sms?date=` (or include last N in the dashboard payload): `{ ticketNo, phone (masked server-side), body, status, createdAt }`.
3. Live push: SSE `GET /api/v1/dashboard/stream` sending "changed" events on sale/cancel/closing (the dashboard then refetches the single endpoint), replacing the 5 s poll.
4. Add `ticketNo` and `soldAt` to `DepartureSheetLine`, and `counterId` to `CounterTotal`.

## Shared foundation changes needed
- None required. Nice to have: `GET /api/v1/counters` (already noted) so cash per counter does not rely on the fake list.

## Open questions for the user
- Should "today's sales" mean tickets **sold today** (cash view, what the owner collects) or tickets **for today's trips** (occupancy view)? The backend currently only gives the latter cheaply. Proposal: totals by sale time, trips by departure.
- Should a closing that was short then corrected still count as a mismatch? (Now: the corrected difference decides.)
- Is a short of a few taka worth red, or should there be a tolerance (e.g. under ৳10 = amber)?
- Should the manager see the same dashboard as the owner, or only some counters/routes?

## Adjustments after the owner decisions
- **"Today's sales" = money taken today (18)**, by sale time, whatever the travel date. Label: "Today's sales (money taken today)". Computed from the same numbers Cash uses: per counter, closings that ended that day (non-superseded, net) + the open shift's position. **Net = that total** and **sales = net + refunds paid**, so net = sales - refunds with no double subtraction (the old trip-based gross minus shift-based refunds is gone). Per-counter bars use the same money.
- Limits (backend gap): a closing has only the net (sales - refunds), so refunds inside already closed shifts are not split out: "refunds" shows only the open shift's refunds, and "sales" is understated by refunds paid in closed shifts (net is exact). A shift that started yesterday and closed today counts fully today. Needs `GET /api/v1/dashboard?date=` with totals by `ticket.sold_at` / `refund.created_at` (see proposal above).
- "Tickets" on the hero card is now explicitly "tickets on today's trips" (travel-date view, from the departure sheets), not tickets sold today.
- **Manager sees all counters (12)**: cash and sales use every counter of the tenant for both OWNER and MANAGER; the backend allows both roles. Checked against the endpoint rules (`CashService.position` / `closingsOn`).
- **Shortfall tolerance (17)**: closings short by more than the setup tolerance are red and counted as mismatches; smaller shortfalls are grey. The counterman's shortfall reason (fake, see Cash notes) shows under the closing.
- Resolved open question: tolerance exists now (setup policy, default 0).
