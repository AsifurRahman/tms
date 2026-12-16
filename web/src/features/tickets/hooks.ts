import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { getTicket, getTrip, qk } from '../../api/endpoints'
import type { Ticket, Uuid } from '../../api/types'

/** Ticket by id plus its trip (stops in Bangla, bus, coach type): both real endpoints. */
export function useTicketAndTrip(ticketId: Uuid | undefined) {
  const ticket = useQuery({
    queryKey: qk.ticket(ticketId ?? ''),
    queryFn: () => getTicket(ticketId!),
    enabled: !!ticketId,
  })
  const trip = useTripOf(ticket.data)
  return { ticket, trip }
}

/** Trip detail for a ticket (cached for a while: stops and bus do not change during a shift). */
export function useTripOf(ticket: Ticket | undefined) {
  return useQuery({
    queryKey: qk.trip(ticket?.tripId ?? ''),
    queryFn: () => getTrip(ticket!.tripId),
    enabled: !!ticket,
    staleTime: 5 * 60_000,
  })
}

/** Current time, re-rendering every `ms` (for live refund quotes). */
export function useNow(ms = 15_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

/** After a cancel: refresh everything that shows this ticket, the trip's seats, the sheet and the cash. */
export function useInvalidateAfterCancel() {
  const qc = useQueryClient()
  return (t: Ticket) => {
    qc.invalidateQueries({ queryKey: qk.ticket(t.id) })
    qc.invalidateQueries({ queryKey: qk.ticketByNo(t.ticketNo) })
    qc.invalidateQueries({ queryKey: qk.seatMap(t.tripId) })
    qc.invalidateQueries({ queryKey: qk.departureSheet(t.tripId) })
    qc.invalidateQueries({ queryKey: ['cashPosition'] })
    qc.invalidateQueries({ queryKey: ['trips'] })
  }
}
