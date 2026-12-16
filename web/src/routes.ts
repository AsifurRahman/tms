import type { Uuid } from './api/types'
import type { CoachType } from './api/fake/setup/types'

/**
 * Every route path of the app, in one place. Features link to each other ONLY through these.
 * `paths` are router patterns; `to` builds concrete URLs.
 *
 *   /login                                     login (shared)
 *   /                                          role-based redirect (shared)
 *   /counter                                   today's trips                (features/selling)
 *   /counter/trips/:tripId?from=&to=           trip screen: stops, seat map, hold, sell (features/selling)
 *   /counter/tickets?no=                       find ticket, reprint, cancel (features/tickets)
 *   /counter/tickets/:ticketId/print?auto=1    80mm ticket print view       (features/tickets)
 *   /counter/trips/:tripId/departure-sheet     A4 departure sheet           (features/tickets)
 *   /counter/cash                              cash position, close shift, closings (features/cash)
 *   /dashboard                                 owner dashboard              (features/dashboard)
 *   /setup                                     setup overview (fake store)  (features/setup-shared)
 *   /setup/routes?route=, /setup/fares?route=&type=   routes+stops, fare matrix  (features/setup-network)
 *   /setup/buses, /setup/layouts?layout=, /setup/schedule   buses, seat layouts, recurring schedule (features/setup-fleet)
 *   /setup/operator, /setup/counters, /setup/staff, /setup/policy   operator, counters, users, policy (features/setup-org)
 */
export const paths = {
  login: '/login',
  home: '/',
  counter: '/counter',
  trip: '/counter/trips/:tripId',
  tickets: '/counter/tickets',
  ticketPrint: '/counter/tickets/:ticketId/print',
  departureSheet: '/counter/trips/:tripId/departure-sheet',
  cash: '/counter/cash',
  dashboard: '/dashboard',
  setup: '/setup',
  setupRoutes: '/setup/routes',
  setupFares: '/setup/fares',
  setupBuses: '/setup/buses',
  setupLayouts: '/setup/layouts',
  setupSchedule: '/setup/schedule',
  setupOperator: '/setup/operator',
  setupCounters: '/setup/counters',
  setupStaff: '/setup/staff',
  setupPolicy: '/setup/policy',
} as const

function withQuery(path: string, q: Record<string, string | number | boolean | undefined>): string {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== false) p.set(k, v === true ? '1' : String(v))
  const s = p.toString()
  return s ? `${path}?${s}` : path
}

export const to = {
  login: () => paths.login,
  counter: () => paths.counter,
  /** from/to = route stop seq (optional; the trip screen defaults to my counter's stop -> last stop) */
  trip: (tripId: Uuid, seg?: { from?: number; to?: number }) =>
    withQuery(`/counter/trips/${tripId}`, { from: seg?.from, to: seg?.to }),
  /** no = ticket number to look up right away */
  tickets: (ticketNo?: string) => withQuery(paths.tickets, { no: ticketNo }),
  /** auto = call window.print() on load (used right after a sale) */
  ticketPrint: (ticketId: Uuid, opts?: { auto?: boolean }) =>
    withQuery(`/counter/tickets/${ticketId}/print`, { auto: opts?.auto }),
  departureSheet: (tripId: Uuid) => `/counter/trips/${tripId}/departure-sheet`,
  cash: () => paths.cash,
  dashboard: () => paths.dashboard,
  setup: () => paths.setup,
  /** routeId = route to open right away */
  setupRoutes: (routeId?: Uuid) => withQuery(paths.setupRoutes, { route: routeId }),
  /** routeId / busType preselect the fare matrix */
  setupFares: (routeId?: Uuid, busType?: CoachType) =>
    withQuery(paths.setupFares, { route: routeId, type: busType }),
  setupBuses: () => paths.setupBuses,
  /** layoutId = layout to open in the designer */
  setupLayouts: (layoutId?: Uuid) => withQuery(paths.setupLayouts, { layout: layoutId }),
  setupSchedule: () => paths.setupSchedule,
  setupOperator: () => paths.setupOperator,
  setupCounters: () => paths.setupCounters,
  setupStaff: () => paths.setupStaff,
  setupPolicy: () => paths.setupPolicy,
}
