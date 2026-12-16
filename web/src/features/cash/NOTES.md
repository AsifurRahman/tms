# Cash feature notes

## Screens
- `/counter/cash`: current shift position (refresh 10 s), close shift (live difference, confirm dialog, 80mm closing receipt with Print), today's closings table (corrections linked to superseded closing).

## Fakes
- None. Uses real `GET /cash/position`, `POST /cash/closings`, `GET /cash/closings?date=`.

## Backend gaps / awkward spots
- `periodStart` is 1970 epoch for a never-closed counter; UI detects year < 1990 and shows "since the counter opened".
- `CashClosing` has no `closedAt` (periodEnd is used) and no counter name; the receipt takes the counter name from the position response.
- Unclear whether the closings list for a counterman is filtered to their own counter; UI filters by counterId anyway.
- Receipt printing hides the page via a scoped `<style>` (visibility trick) rather than a dedicated print route.

## Open questions
- Should a counterman be allowed to close with a zero/very large difference without a reason note?
- Should the receipt show a signature line / counterman name?

## Adjustments after the owner decisions
- **Shortfall tolerance (17)**: read from the setup store (`getPolicy().cashShortfallTolerancePoisha`, default 0; stands in for `GET /api/v1/setup/policy`). A shortfall larger than the tolerance is red and the counterman must write a reason (min 3 characters) before closing; a shortfall within tolerance is grey with a hint. The same rule colours the closings table and the receipt.
- **Reason note is FAKE** (`saveClosingNote` in `api/fake/dashboard.ts`, localStorage per browser, DemoBadge). Stands in for `POST /api/v1/cash/closings {actualPoisha, note}` and `CashClosing.note`. **Backend gap: closing has no note column; backend must also enforce "note required when short > tolerance".**
- Manager (01700000002) sees every counter's cash through the dashboard (backend allows `cash/position?counterId=` and `cash/closings?date=` for MANAGER); `/counter/cash` stays a counterman screen.
