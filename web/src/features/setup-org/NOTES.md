# setup-org notes

Screens: `/setup/operator` (profile + live 80mm ticket preview), `/setup/counters`, `/setup/staff`, `/setup/policy`.

## Backend endpoints needed
- Operator: `GET/PUT /api/v1/setup/operator` (tenant + phone, address, logo, ticket footer, SMS sender). Logo is a data URL in the fake; real: upload endpoint + storage.
- Counters: `GET/POST /api/v1/setup/counters`, `PUT/PATCH .../{id}` (no delete). Staff count is derived client-side from users.
- Staff: `GET/POST /api/v1/setup/users`, `PUT/PATCH .../{id}`, `POST .../{id}/reset-password` (returns one-time temp password; real backend must force a password change on first login).
- Policy: `GET/PUT /api/v1/setup/policy` (refund bands, hold minutes, sales-close minutes, cash shortfall tolerance, quota cutoff, refund approval limit). Backend must honor sales-close and tolerance (not enforced today).

## Open questions
- Is the AGENT role in scope? Hidden from the staff form and role list.
- Should refund bands allow fractional hours (UI allows 0.5 steps, stored as minutes)?
- Should a deactivated counter block its countermen from logging in? (UI only warns.)
- Quota cutoff and refund approval limit are shown on the policy page too (store requires them).

## Shared foundation changes needed
None.
