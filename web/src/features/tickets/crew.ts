import { load } from '../../api/fake/setup/storage'
import type { Instant } from '../../api/types'

/**
 * FAKE crew lookup for the departure sheet (owner decision 6). Real trips come from the backend, the crew lives in the
 * setup store, so a trip is matched to a setup schedule by route name + departure time (Asia/Dhaka HH:mm) + weekday.
 * The crew is the one-day swap (tripCrew) for that date, else the schedule's default.
 * Stands in for: trip.driver / trip.supervisor on GET /api/v1/trips/{id}/departure-sheet (driverName/supervisorName exist
 * there but nothing fills them); in the real system a trip is generated from a schedule and carries its crew.
 */
export interface SheetCrew {
  driver: string | null
  supervisor: string | null
  /** true when a one-day swap applied */
  swapped: boolean
}

const dhaka = (iso: Instant, opts: Intl.DateTimeFormatOptions, locale = 'en-GB') =>
  new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Dhaka', ...opts }).format(new Date(iso))

const WEEKDAY: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 }

/** Names (Bangla) of the crew for this trip, or null when no setup schedule matches (print blank lines). */
export function crewForTrip(routeName: string, departsAt: Instant): SheetCrew | null {
  const time = dhaka(departsAt, { hour: '2-digit', minute: '2-digit', hour12: false })
  const date = dhaka(departsAt, { year: 'numeric', month: '2-digit', day: '2-digit' }, 'en-CA')
  const dow = WEEKDAY[dhaka(departsAt, { weekday: 'short' }, 'en-US')]
  const routeIds = load('routes')
    .filter((r) => r.name === routeName)
    .map((r) => r.id)
  const matches = load('schedules').filter(
    (sc) => routeIds.includes(sc.routeId) && sc.departureTime === time && sc.daysOfWeek.includes(dow as 1),
  )
  const sc = matches.find((x) => x.active) ?? matches[0]
  if (!sc) return null
  const override = load('tripCrew').find((o) => o.scheduleId === sc.id && o.date === date)
  const driverId = override ? override.driverId : (sc.defaultDriverId ?? null)
  const supervisorId = override ? override.supervisorId : (sc.defaultSupervisorId ?? null)
  const crew = load('crew')
  const name = (id: string | null) => crew.find((c) => c.id === id)?.nameBn ?? null
  return { driver: name(driverId), supervisor: name(supervisorId), swapped: !!override }
}
