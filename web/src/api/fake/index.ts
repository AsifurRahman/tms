/**
 * FAKES: everything the web prototype shows that the backend cannot provide yet lives in this folder, and only here.
 *
 * Convention
 * - One file per feature: fake/selling.ts, fake/tickets.ts, fake/cash.ts, fake/dashboard.ts (shared identity bits: fake/tenant.ts).
 * - Setup (owner configuration) is a separate localStorage-backed store: import from fake/setup (not re-exported here).
 * - Every exported fake has a comment `Stands in for: <METHOD /api/v1/...>` naming the backend endpoint (existing or
 *   proposed) that should replace it, so it can be found with a grep for "Stands in for".
 * - Prefer deriving fakes from real data (e.g. compute from a real Ticket) over hard-coded samples.
 * - Fakes return Promises or plain values with the same shape the real endpoint would, so swapping is a one-line change.
 * - Any UI that shows faked data renders <DemoBadge /> (src/components/DemoBadge.tsx) next to it.
 * - List every fake in web/PROTOTYPE-NOTES.md under its feature.
 */
export * from './tenant'
