// Stands in for: GET /api/v1/setup/summary (proposed) counts for the /setup overview
/**
 * FAKE setup store (browser localStorage only; nothing is sent to the server). See web/PROTOTYPE-NOTES.md "Setup".
 *
 *   types.ts    entity types           storage.ts  localStorage, SetupError, setupQk, resetSetupDemoData
 *   seed.ts     demo tenant seed       network.ts  routes, stops, fares
 *   fleet.ts    layouts, buses, schedules         org.ts      operator, counters, users, policy
 *
 * Usage with TanStack Query:
 *   useQuery({ queryKey: setupQk.routes(), queryFn: listRoutes })
 *   useSetupMutation(createRoute)   // src/features/setup-shared: invalidates setupQk.all on success
 */
import { delay, load } from './storage'
import type { SetupSummary } from './types'

export * from './fleet'
export * from './network'
export * from './org'
export { DEMO_IDS } from './seed'
export { FAKE_LATENCY_MS, STORE_VERSION, SetupError, isSetupError, resetSetupDemoData, setupQk } from './storage'
export type * from './types'

export async function getSetupSummary(): Promise<SetupSummary> {
  const policy = load('policy')
  return delay({
    routes: load('routes').length,
    fares: load('fares').length,
    buses: load('buses').length,
    layouts: load('layouts').length,
    schedules: load('schedules').length,
    counters: load('counters').length,
    users: load('users').length,
    refundBands: policy.refundBands.length,
  })
}
