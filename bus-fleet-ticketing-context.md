# Bus Fleet and Ticketing System (Bangladesh): Project Context

Last updated: 2026-12-16 (rev 2: review fixes). Status: idea stage, no code yet.
Purpose of this file: give a coding session the market findings, the feature scope
that survived a market cross-check, and the technical constraints.

## 1. Product in one paragraph

A multi-tenant, operator-side system for small and mid-size intercity bus companies
in Bangladesh (roughly 10-100 buses). It joins counter ticketing, trip accounting
and fleet/compliance management in one place. It is NOT a consumer ticket
marketplace and does NOT include GPS hardware. It integrates with both.

## 2. Market findings (with evidence level)

Evidence levels: CONFIRMED = multiple sources or a primary source.
PARTLY = vendor claims or indirect evidence. UNVERIFIED = my assumption, needs field check.

| # | Finding | Level | Source |
|---|---------|-------|--------|
| F1 | Consumer marketplaces are crowded: Shohoz (100+ operators, 80-90k bus tickets/day), bdtickets (Robi), Jatri, BUSBD, Paribahan.com | CONFIRMED | tbsnews.net/node/1139816, daily-sun.com/eid-privilege/863749 |
| F2 | Online is only a bit over 20% of bus ticket purchases; counters still dominate | PARTLY (industry estimate) | daily-sun.com/eid-privilege/863749 |
| F3 | Operator-side ticketing software already exists. Jatri sells real-time ticketing, central seat inventory, automated accounting, live dashboard, multi-counter and online sync, and says it covers all 64 districts. Shohoz also sells operator software. Local vendors (Codeware, Bdtask Bus365) sell counter panel, Android POS, agent management, parcel manager | CONFIRMED | jatri.co/paas/e-ticketing-inventory, tbsnews.net/node/715102 |
| F4 | The pain operators are sold on is revenue leakage, cash mismatch, manual errors, no real-time visibility, slow counters | PARTLY (vendor positioning, consistent across Jatri and Shohoz) | jatri.co/platform/e-ticketing-inventory |
| F5 | GPS is mandatory on all public transport vehicles since 1 Aug 2026. Proof of installation is required at registration and fitness renewal, with a live demo through a mobile app | CONFIRMED | thedailystar.net/news/news/gps-tracking-mandatory-public-transport-august-1-4234056 |
| F6 | BRTA approved 26 companies to sell devices; several have API links to BRTA's central server. Tracking vendors (iTracker, Bondstein, BDCOM, Autonemo, LocomotePro) already bundle fleet dashboards, fuel monitoring, maintenance reminders | CONFIRMED | en.bonikbarta.com/bangladesh/brQvjM00bCIKBfPX |
| F7 | Document compliance is poor: about 50,000 of 102,668 registered buses, minibuses and human haulers lack an updated fitness certificate. Late renewal carries fines | CONFIRMED | en.bonikbarta.com/business/9y1XHN7VbADvqwBU |
| F8 | Dhaka city-bus e-ticketing has repeatedly stalled (slow POS at rush hour, owner resistance, staff on daily-deposit contracts) | CONFIRMED | tbsnews.net/node/677570, dhakatribune.com (23 Oct 2026) |
| F9 | Owners are under cost pressure from fuel prices and informal payments, so willingness to pay for software is limited | PARTLY | dhakatribune.com/bangladesh/dhaka/337795 |

### Correction to the first draft

The first draft said nobody covers ticket-to-cash reconciliation well. F3 weakens
that: Jatri and others already sell counter ticketing with accounting. Ticketing
alone is therefore table stakes, not a differentiator. The remaining gap is joining
ticket revenue with trip costs, maintenance and compliance per bus, and that gap is
supported by reasoning, not by direct evidence of demand. Treat it as the main
hypothesis to test.

## 3. Feature cross-check

Verdict key: MUST = needed to be taken seriously. DIFF = possible differentiator.
LATER = real but not first. VALIDATE = do not build before field confirmation. CUT = dropped.

| Feature | Market evidence | Verdict |
|---------|-----------------|---------|
| Counter seat booking, cancel, hold, thermal print | Every competitor has it (F3) | MUST |
| Multi-counter seat sync with per-counter quotas | Jatri lists multi-counter sync (F3) | MUST |
| Departure sheet / waybill print per trip | Standard in local software | MUST (was missing in draft 1) |
| Agent and commission management | Standard in local software | MUST (was missing in draft 1) |
| SMS ticket and QR boarding check | Common; Jatri uses QR on waterways | MUST for SMS, LATER for QR |
| Counter cash settlement and trip expense entry | Core operator pain (F4) | MUST |
| Profit per trip and per bus (revenue minus fuel, toll, staff, maintenance) | Not clearly offered by ticketing vendors; pain is plausible (F4, F9) | DIFF, VALIDATE |
| Owner mobile dashboard in Bangla | "No real-time visibility" is a named pain (F4) | MUST |
| Document expiry alerts (fitness, route permit, tax token, insurance, driver licence, GPS subscription) | Poor compliance and fines (F7); GPS now tied to fitness renewal (F5). Cheap to build. Risk: owners who ignore compliance will not pay for it | DIFF, low cost |
| Vehicle register, service schedule by km, parts and tyres, breakdown log | Offered by tracking vendors and Bus365, but no evidence small operators pay for it | LATER, VALIDATE |
| GPS integration (read location from the operator's existing tracker) | Every bus now has a device (F5), so data exists. Depends on vendor APIs | LATER |
| Own GPS hardware | 26 approved vendors (F6) | CUT |
| Parcel / cargo booking | Local vendors ship a parcel manager; intercity buses carry parcels | VALIDATE (was missing in draft 1) |
| Operator's own online booking page with bKash, Nagad, card | Online share is small (F2) and marketplaces own the traffic (F1) | LATER |
| Marketplace inventory API (Shohoz, bdtickets) | Needs commercial agreements; marketplaces also sell competing operator software | VALIDATE |
| Staff and driver records, trip allowance, performance | Bus365 lists HRM and performance | LATER |
| Dynamic pricing | Non-AC fares are government-set per km, so little room | CUT for now |
| Dhaka city-bus ticketing | Repeated failure (F8) | CUT |
| Consumer marketplace app | Crowded (F1) | CUT |

## 4. Open questions for field validation

Ask 10-15 operators before committing to the DIFF items.

1. What software do you use at counters now, and what does it cost per month or per ticket?
2. How do you split seats between counters, and who can release unsold seats?
3. How is cash settled each night, and where do mismatches come from?
4. Do you know profit per bus per month today? Would you pay to know it?
5. Who tracks fitness, route permit and tax token dates, and how often are they missed?
6. Which GPS vendor do you use since the August 2026 rule, and do you open its dashboard?
7. How much revenue comes from parcels, and how is it recorded?
8. Would you switch from your current counter software, and what would stop you?
9. Do you resell a seat after a passenger gets off at an intermediate stop?
10. What is your cancellation and refund rule today, and who approves refunds?
11. Would you pay per ticket or a flat fee per bus per month, and how much?

## 4a. Pricing hypothesis (UNVERIFIED)

Owners are cost-sensitive (F9), so pricing must be low and tied to usage.
Starting hypothesis to test with Q1 and Q11:
- Per bus per month subscription as the default (predictable for the owner).
- Per ticket fee as an alternative for operators who prefer pay-as-you-go.
- SMS billed at cost plus a small margin, separate from the subscription.
- No setup fee for the pilot operator.
Exact numbers are set after field interviews; do not hard-code a pricing model in code.
Keep billing as a separate module so either model can be switched on per tenant.

## 5. MVP scope

In:
- Tenant (operator) setup, users and roles: owner, manager, counterman, supervisor, agent
- Master data: buses with seat layouts, routes, boarding points, counters, fares,
  staff (drivers, supervisors, helpers)
- Trips: schedule, assign bus, driver and supervisor
- Counter booking: hold, sell, cancel, print, SMS, per-counter quota,
  segment sales (see section 6)
- Cancellation and refund with a per-tenant policy (see section 6)
- Agents: agent accounts, seat quota or open sale, commission per ticket
  (flat or percent), commission statement
- Departure sheet print
- Counter cash closing and trip expense entry
- Daily reports: sales by counter and agent, occupancy by trip, cash position
- Owner mobile dashboard in Bangla: today's sales, occupancy, cash position,
  cash mismatches, documents expiring soon (read-only, phone-first)
- Document expiry register with alerts

Out (until validated): maintenance, GPS feeds, online payments, marketplace API,
parcel, HR, analytics.

## 6. Technical constraints

- Stack: Java, Spring Boot, PostgreSQL, Redis. Modular monolith first.
- Multi-tenancy: one tenant per operator, tenant_id on every row. Enforce twice:
  PostgreSQL row-level security (policy on tenant_id = current_setting('app.tenant_id'),
  set per transaction) and a tenant filter in the application layer. Never rely on
  the application filter alone.
- Seat inventory is the critical invariant: a seat on a trip can never be
  allocated to two overlapping segments at the same time.
  - Segment sales are allowed. Each RouteStop has a sequence number. An allocation
    covers the half-open range [from_seq, to_seq). Dhaka->Cumilla and
    Cumilla->Chattogram on the same seat do not overlap, so both can be sold.
    A tenant can switch segment resale off, in which case every sale covers the
    full route.
  - Holds and tickets live in one table, SeatAllocation, with status
    HELD, SOLD, CANCELLED, EXPIRED. A hold therefore blocks a sale and vice versa.
  - Enforce in the database with an exclusion constraint (btree_gist):
    EXCLUDE USING gist (trip_id WITH =, seat_no WITH =,
    int4range(from_seq, to_seq) WITH &&) WHERE (status IN ('HELD','SOLD')).
  - Holds expire through an expires_at column plus a sweeper job that sets
    status EXPIRED. Redis may cache seat maps but is never the source of truth.
- Offline tolerance: counters lose connectivity. Per-counter seat quotas allow
  selling offline against the quota and syncing later without double booking.
  Every offline sale needs a client-generated id (UUID) for idempotent sync.
  - Quota release rule: a manager cannot take seats back from a counter that is
    offline. Release happens only when (a) the counter is online and confirms the
    release, or (b) the quota cutoff passes (per tenant, default 2 hours before
    departure), after which the counter app stops selling from that quota offline.
    Seats released at cutoff return to the shared pool.
  - The counter app records the server time of its last sync and refuses offline
    sales after the cutoff, even if the device clock is wrong.
- Cancellation and refund: per-tenant policy table with time bands before
  departure and refund percentage per band (for example: more than 24h 90%,
  2-24h 50%, under 2h no refund). Refunds above a tenant-set amount need manager
  approval. A refund is its own record; the ticket is never edited in place.
- Peak load: Eid demand is many times normal. Load-test booking paths.
- Counter client: native Android app (Kotlin). Not a PWA: most cheap 58mm Bluetooth
  thermal printers use Bluetooth Classic (SPP, ESC/POS), which browsers cannot reach.
  Must run on low-end phones and store the offline quota and unsynced sales locally.
- Owner dashboard: mobile web or the same Android app, read-only, Bangla first.
- SMS: through a local gateway with an HTTP API (choose during pilot; compare
  price per SMS, Bangla Unicode support and delivery reports). Keep it behind an
  interface so the provider can change. Log every SMS with cost per tenant for billing.
- Language: Bangla and English UI, Bangla numerals optional per user.
- Money: BDT, stored as BIGINT poisha (1 taka = 100 poisha). Never floating point.
  Convert to taka only for display.
- Audit: every sale, cancel, refund, quota change and cash closing is append-only
  and attributed to a user, in an AuditLog table that the application can insert
  into but never update or delete (enforced by database grants).
- Time: store UTC, display Asia/Dhaka.

## 7. Initial domain model

All tables carry tenant_id. Money columns are BIGINT poisha.

- Tenant (name, settings: segment resale on/off, quota cutoff minutes, refund approval limit)
- User, Role (owner, manager, counterman, supervisor, agent)
- Counter (belongs to tenant, has location)
- Staff (name, phone, type: driver, supervisor, helper; licence no for drivers)
- Agent (name, phone, linked user, commission type: flat or percent, commission value)
- Bus (registration no, seat layout, type AC/non-AC)
- SeatLayout, Seat
- Route, RouteStop (route, stop, sequence no), Fare (route, bus type, from stop, to stop)
- Trip (route, date-time, bus, driver staff id, supervisor staff id, status)
- CounterQuota (trip, counter or agent, seat set, cutoff at, status: ACTIVE, RELEASED)
- SeatAllocation (trip, seat no, from_seq, to_seq, status: HELD, SOLD, CANCELLED,
  EXPIRED, expires at, client id for idempotent sync). Replaces separate
  Ticket and SeatHold tables; protected by the exclusion constraint in section 6
- Ticket (seat allocation, passenger name and phone, boarding point, fare,
  sold by user, counter or agent, ticket no)
- CancellationPolicy (tenant, hours before departure from/to, refund percent)
- Refund (ticket, amount, reason, requested by, approved by, status)
- AgentCommission (agent, ticket, amount; reversed by a negative row on cancel)
- CashClosing (counter, date, expected, actual, difference)
- TripExpense (trip, type: fuel, toll, staff allowance, other, amount)
- VehicleDocument (bus or staff, type, number, expiry date)
- SmsLog (ticket or alert, phone, provider, status, cost)
- AuditLog (user, action, entity, entity id, before/after JSON, timestamp; append-only)

Derived, not stored: departure sheet, daily reports and owner dashboard figures are
queries over the tables above.

## 8. Suggested phases

1. MVP as in section 5, piloted with one operator.
2. Profit per trip and per bus, plus parcel if validated.
3. Maintenance and GPS integration.
4. Online channel and marketplace integration.
5. Analytics: occupancy forecasting, anomaly detection on cash and fuel.
