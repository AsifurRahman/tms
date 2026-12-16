import { useQueries, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { getCashPosition, getClosings, getDepartureSheet, getTrip, getTrips, qk } from '../../api/endpoints'
import { fakeCounters, type FakeCounter } from '../../api/fake'
import { getPolicy, setupQk } from '../../api/fake/setup'
import type { CashClosing, CashPosition, DepartureSheet, LocalDate, Poisha, TripDetail, TripSummary, Uuid } from '../../api/types'

/** Poll interval; stands in for the later Server-Sent Events push. */
export const POLL_MS = 5000

export interface CounterSales {
  name: string | null
  counter?: FakeCounter
  /** money taken at this counter in the period (sales by sale time) */
  farePoisha: Poisha
}

export interface ClosingRow {
  closing: CashClosing
  /** the closing this one corrected (when it is a correction) */
  original?: CashClosing
}

export interface CounterCash {
  counter: FakeCounter
  position?: CashPosition
  positionError?: unknown
  closings: ClosingRow[]
}

/**
 * Everything the dashboard shows, assembled from the real endpoints (N+3 requests per poll, see NOTES.md):
 * trips(date) + departure sheet per trip + closings(date) + cash position per counter (today only).
 */
export function useDashboardData(tenantId: Uuid, date: LocalDate, isToday: boolean) {
  const counters = useMemo(() => fakeCounters(tenantId), [tenantId])
  const poll = isToday ? POLL_MS : false

  const trips = useQuery({ queryKey: qk.trips(date), queryFn: () => getTrips(date), refetchInterval: poll })
  const tripList: TripSummary[] = trips.data ?? []

  const sheets = useQueries({
    queries: tripList.map((t) => ({
      queryKey: qk.departureSheet(t.id),
      queryFn: () => getDepartureSheet(t.id),
      refetchInterval: poll,
    })),
  })
  // trip detail: stop names in Bangla and stop times (for the drawer and SMS text); does not change, fetched once
  const details = useQueries({
    queries: tripList.map((t) => ({ queryKey: qk.trip(t.id), queryFn: () => getTrip(t.id), staleTime: Infinity })),
  })

  // cash shortfall tolerance from the setup store (decision 17). Stands in for GET /api/v1/setup/policy
  const policy = useQuery({ queryKey: setupQk.policy(), queryFn: getPolicy })
  const tolerancePoisha = policy.data?.cashShortfallTolerancePoisha ?? 0

  const closings = useQuery({ queryKey: qk.closings(date), queryFn: () => getClosings(date), refetchInterval: poll })

  const positions = useQueries({
    queries: counters.map((c) => ({
      queryKey: qk.cashPosition(c.id),
      queryFn: () => getCashPosition(c.id),
      refetchInterval: poll,
      enabled: isToday,
    })),
  })

  const sheetById: Record<Uuid, DepartureSheet | undefined> = {}
  tripList.forEach((t, i) => (sheetById[t.id] = sheets[i]?.data))
  const detailById: Record<Uuid, TripDetail | undefined> = {}
  tripList.forEach((t, i) => (detailById[t.id] = details[i]?.data))
  const loadedSheets = sheets.map((q) => q.data).filter((d): d is DepartureSheet => !!d)

  // ---- seats (travel-date view of this day's trips; NOT money) ----
  const liveTrips = tripList.filter((t) => t.status !== 'CANCELLED')
  const seatsSold = liveTrips.reduce((a, t) => a + t.seatsSold, 0)
  const seatsTotal = liveTrips.reduce((a, t) => a + t.seatsTotal, 0)
  const ticketsSold = loadedSheets.reduce((a, s) => a + s.totalTickets, 0)
  const posData = positions.map((p) => p.data).filter((d): d is CashPosition => !!d)
  const refundCount = posData.reduce((a, p) => a + p.refundCount, 0)

  // ---- money taken (owner decision 18): by SALE time, whatever the travel date, same arithmetic as the Cash screen ----
  // Per counter: closings that ended on this day (net, the corrected one when superseded) + the open shift's position.
  // The backend closing has only the net (sales - refunds); the sales/refund split exists only for the open shift.
  const allClosings = closings.data ?? []
  const supersededIds = new Set(allClosings.map((c) => c.supersedesId).filter(Boolean))
  const cash: CounterCash[] = counters.map((c, i) => ({
    counter: c,
    position: positions[i]?.data,
    positionError: positions[i]?.error ?? undefined,
    closings: allClosings
      .filter((cl) => cl.counterId === c.id && !supersededIds.has(cl.id))
      .sort((a, b) => b.periodEnd.localeCompare(a.periodEnd))
      .map((cl) => ({ closing: cl, original: allClosings.find((o) => o.id === cl.supersedesId) })),
  }))
  const closedNet = (c: CounterCash) => c.closings.reduce((a, r) => a + r.closing.expectedPoisha, 0)
  const netPoisha = cash.reduce((a, c) => a + closedNet(c) + (c.position?.expectedPoisha ?? 0), 0)
  const refundsPoisha = isToday ? posData.reduce((a, p) => a + p.refundsPoisha, 0) : null
  // sales = net + refunds, so that net = sales - refunds exactly (no double subtraction)
  const grossPoisha = netPoisha + (refundsPoisha ?? 0)
  const counterSales: CounterSales[] = cash
    .map((c) => ({ name: c.counter.name, counter: c.counter, farePoisha: closedNet(c) + (c.position?.salesPoisha ?? 0) }))
    .sort((a, b) => b.farePoisha - a.farePoisha)
  // a mismatch = short by more than the tolerance (decision 17); over is not a mismatch here
  const isShort = (diff: Poisha) => diff < -tolerancePoisha
  const mismatchCount = cash.reduce((a, c) => a + c.closings.filter((r) => isShort(r.closing.differencePoisha)).length, 0)

  const all = [trips, closings, ...sheets, ...positions]
  const updatedAt = Math.max(0, ...all.map((q) => q.dataUpdatedAt))
  const fetching = all.some((q) => q.isFetching)
  const error = trips.error ?? closings.error ?? sheets.find((q) => q.error)?.error ?? null
  const loading = trips.isPending

  return {
    loading,
    error,
    fetching,
    updatedAt,
    trips: tripList,
    sheetById,
    detailById,
    loadedSheets,
    totals: { ticketsSold, grossPoisha, netPoisha, refundsPoisha, refundCount, seatsSold, seatsTotal, tripCount: tripList.length },
    tolerancePoisha,
    counterSales,
    cash,
    mismatchCount,
    requestCount: 2 + tripList.length * 2 + (isToday ? counters.length : 0),
  }
}

export type DashboardData = ReturnType<typeof useDashboardData>
