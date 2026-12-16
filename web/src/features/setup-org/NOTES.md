# setup-org notes

Screens: `/setup/operator` (profile + live 80mm ticket preview), `/setup/counters`, `/setup/staff`, `/setup/policy`.

## Backend endpoints needed
- Operator: `GET/PUT /api/v1/setup/operator` (tenant + phone, address, logo, ticket footer, SMS sender). Logo is a data URL in the fake; real: upload endpoint + storage.
- Counters: `GET/POST /api/v1/setup/counters`, `PUT/PATCH .../{id}` (no delete). Staff count is derived client-side from users.
- Staff: `GET/POST /api/v1/setup/users`, `PUT/PATCH .../{id}`, `POST .../{id}/reset-password` (returns one-time temp password; real backend must force a password change on first login).
- Policy: `GET/PUT /api/v1/setup/policy` (refund bands, hold minutes, sales-close minutes, cash shortfall tolerance, quota cutoff, refund approval limit). Backend must honor sales-close and tolerance (not enforced today).

## Open questions
- Is the AGENT role in scope? Hidden from the staff form and role list.
- Quota cutoff and refund approval limit are shown on the policy page too (store requires them).

## Shared foundation changes needed
None.

## Adjustments after the owner decisions (docs: web/PROTOTYPE-DECISIONS.md)
- **Crew (6)**: staff page has tabs "Logins" / "Drivers and supervisors" (`/setup/staff?tab=crew`, no new route). `org.ts`: `listCrew`, `createCrew`, `updateCrew`, `setCrewActive` (no delete; phone format and uniqueness like staff, driver needs a licence no.). Stored as `CrewMember` under `load('crew')`, exactly the types.ts shape, so the fleet agent's schedule defaults and the departure sheet read it. Real: `GET/POST /api/v1/setup/crew`, `PUT/PATCH .../{id}`.
- **Refund bands in whole hours (16)**: editor takes integer hours (step 1, "whole hours only" message); `updatePolicy` rejects `minMinutesBefore % 60 != 0`.
- **Cash shortfall tolerance (17)**: default 0 (seed). The policy field now explains: 0 = any shortfall is red and needs a reason; otherwise "more than ৳X". Used by Cash and the dashboard.
- **Closed counter (13)**: deactivating a counter asks for confirmation and names the active countermen who cannot log in until moved; the staff list marks them "counter closed - cannot log in". FAKE: nothing blocks a real login. **Backend gap: login (and token refresh) must check counter.active for COUNTERMAN users.**
- **Manager is view only (11)**: operator, counters, staff, crew and policy pages disable every control (`<fieldset disabled>`) or hide add/edit/activate/save buttons when `useCanEditSetup()` is false. The overview hides "reset demo data" for managers.
- **Overview**: cards show stops, crew and fare period counts (extra strings in `setup-shared/pages/overviewStrings.ts`) and a card to the crew tab.
- Manager role description on the staff page updated (view setup, sees all counters' cash, can swap a day's crew).
