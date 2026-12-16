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
import type { CoachType, SetupSummary } from './types'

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
    stops: load('stops').length,
    crew: load('crew').length,
    farePeriods: load('farePeriods').length,
  })
}

/** Every coach type, in the order screens list them (owner decision 3). */
export const COACH_TYPES: CoachType[] = ['NON_AC', 'AC', 'BUSINESS', 'SLEEPER', 'DOUBLE_DECK_SLEEPER']

const COACH_LABELS: Record<CoachType, { bn: string; en: string }> = {
  NON_AC: { bn: 'নন-এসি', en: 'Non-AC' },
  AC: { bn: 'এসি', en: 'AC' },
  BUSINESS: { bn: 'বিজনেস', en: 'Business' },
  SLEEPER: { bn: 'স্লিপার', en: 'Sleeper' },
  DOUBLE_DECK_SLEEPER: { bn: 'ডাবল ডেকার স্লিপার', en: 'Double-deck sleeper' },
}

export function coachTypeLabel(t: CoachType, lang: 'bn' | 'en'): string {
  return COACH_LABELS[t][lang]
}
