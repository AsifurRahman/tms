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
