import { useQueries, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { getCashPosition, getClosings, getDepartureSheet, getTrip, getTrips, qk } from '../../api/endpoints'
import { fakeCounters, type FakeCounter } from '../../api/fake'
import type { CashClosing, CashPosition, DepartureSheet, LocalDate, Poisha, TripDetail, TripSummary, Uuid } from '../../api/types'

/** Poll interval; stands in for the later Server-Sent Events push. */
export const POLL_MS = 5000

export interface CounterSales {
  /** counter name as the backend sends it (English), null = no counter */
  name: string | null
  counter?: FakeCounter
  tickets: number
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

  // ---- totals ----
  const liveTrips = tripList.filter((t) => t.status !== 'CANCELLED')
  const seatsSold = liveTrips.reduce((a, t) => a + t.seatsSold, 0)
  const seatsTotal = liveTrips.reduce((a, t) => a + t.seatsTotal, 0)
  const ticketsSold = loadedSheets.reduce((a, s) => a + s.totalTickets, 0)
  const grossPoisha = loadedSheets.reduce((a, s) => a + s.totalFarePoisha, 0)
  const posData = positions.map((p) => p.data).filter((d): d is CashPosition => !!d)
  const refundsPoisha = isToday ? posData.reduce((a, p) => a + p.refundsPoisha, 0) : null
  const refundCount = posData.reduce((a, p) => a + p.refundCount, 0)

  // ---- sales by counter (merge each sheet's totalsByCounter) ----
  const byName = new Map<string, CounterSales>()
  for (const s of loadedSheets)
    for (const ct of s.totalsByCounter) {
      const k = ct.counterName ?? ''
      const row = byName.get(k) ?? {
        name: ct.counterName,
        counter: counters.find((c) => c.name === ct.counterName),
        tickets: 0,
        farePoisha: 0,
      }
      row.tickets += ct.tickets
      row.farePoisha += ct.farePoisha
      byName.set(k, row)
    }
  // show every known counter, even with no sales yet
  for (const c of counters) if (!byName.has(c.name)) byName.set(c.name, { name: c.name, counter: c, tickets: 0, farePoisha: 0 })
  const counterSales = [...byName.values()].sort((a, b) => b.farePoisha - a.farePoisha)

  // ---- cash by counter ----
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
  const mismatchCount = cash.reduce((a, c) => a + c.closings.filter((r) => r.closing.differencePoisha !== 0).length, 0)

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
    totals: { ticketsSold, grossPoisha, refundsPoisha, refundCount, seatsSold, seatsTotal, tripCount: tripList.length },
    counterSales,
    cash,
    mismatchCount,
    requestCount: 2 + tripList.length * 2 + (isToday ? counters.length : 0),
  }
}

export type DashboardData = ReturnType<typeof useDashboardData>
