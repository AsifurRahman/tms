# Prototype decisions (owner answers, 2026-12-16)

These answer the open questions raised while building the prototype. They bind the prototype
adjustments and the backend plan (Plan 2).

## Setup and data model
1. **Editing after tickets are sold:** keep the old version. Sold tickets keep their fare, stops and
   seat layout; changes apply to new sales and to trips with no sales. (Backend: versioned routes,
   fares and layouts.)
2. **Bus location:** the schedule tracks each bus's arrival city and warns when its next trip starts
   in a different city (in addition to the overlap check).
3. **Coach types:** support all of them: AC, Non-AC, Sleeper, Business/Premium and Double-deck
   sleeper (the layout designer needs two decks).
4. **Seat numbering:** A1, A2, B1… (row letter + position).
5. **Special fares (Eid, holidays):** dated fare periods. The owner sets a fare table valid from
   date X to date Y; it applies automatically and reverts afterwards.
6. **Crew:** each schedule has a default driver and supervisor; a manager can swap them for one
   day's trip. Crew names print on the departure sheet.
7. **Fare model:** a fare for every boarding/dropping stop pair (the matrix).
8. **Stops:** one shared stop list; routes pick from it.
9. **Return routes:** after saving a route, offer to create the reverse route (stops reversed,
   travel times mirrored, editable).
10. **Schedule coach type:** the schedule sets the coach type; only buses of that type can be
    assigned, and that type's fare table applies.

## Roles and access
11. **Manager in Setup:** view only. Only the owner changes setup.
12. **Manager scope:** sees all counters in Cash and on the dashboard.
13. **Deactivated counter:** its countermen cannot log in until moved to an active counter.
14. **Agents (commission sellers):** later, not in the MVP.

## Selling, cash and reports
15. **Multi-seat sale:** all or nothing.
16. **Refund bands:** whole hours only.
17. **Cash shortfall tolerance:** ৳0 by default (any shortfall is red and needs a note); the owner can
    change it in Rules and policy.
18. **Dashboard "today's sales":** money taken today, whatever the travel date (matches the cash
    drawer).
