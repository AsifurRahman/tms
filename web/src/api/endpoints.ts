import { api, qs, request } from './client'
import { storeAuth } from './tokens'
import type {
  AuthResult,
  CancelRequest,
  CashClosing,
  CashPosition,
  DepartureSheet,
  Hold,
  HoldRequest,
  LocalDate,
  LoginRequest,
  Refund,
  SeatMap,
  SellRequest,
  Ticket,
  TripDetail,
  TripSummary,
  Uuid,
} from './types'

/** Typed functions for every real backend endpoint. Paths go through the Vite proxy (/api -> :8080). */

// ---- auth ----
export async function login(req: LoginRequest): Promise<AuthResult> {
  const result = await request<AuthResult>('POST', '/api/v1/auth/login', req, { auth: false })
  storeAuth(result)
  return result
}
// refresh: see refreshTokens() in client.ts (used automatically on 401 and on app start)

// ---- trips ----
/** Today's trips (Dhaka date) when date is omitted. */
export const getTrips = (date?: LocalDate) => api.get<TripSummary[]>(`/api/v1/trips${qs({ date })}`)
export const getTrip = (tripId: Uuid) => api.get<TripDetail>(`/api/v1/trips/${tripId}`)

// ---- seats / holds ----
export const getSeatMap = (tripId: Uuid, fromSeq: number, toSeq: number) =>
  api.get<SeatMap>(`/api/v1/trips/${tripId}/seats${qs({ fromSeq, toSeq })}`)
export const holdSeat = (tripId: Uuid, req: HoldRequest) => api.post<Hold>(`/api/v1/trips/${tripId}/holds`, req)
export const releaseHold = (allocationId: Uuid) => api.del(`/api/v1/holds/${allocationId}`)

// ---- tickets ----
export const sellTicket = (req: SellRequest) => api.post<Ticket>('/api/v1/tickets', req)
export const getTicket = (ticketId: Uuid) => api.get<Ticket>(`/api/v1/tickets/${ticketId}`)
export const getTicketByNo = (ticketNo: string) => api.get<Ticket>(`/api/v1/tickets${qs({ ticketNo })}`)
export const cancelTicket = (ticketId: Uuid, req: CancelRequest = {}) =>
  api.post<Refund>(`/api/v1/tickets/${ticketId}/cancel`, req)

// ---- departure sheet ----
export const getDepartureSheet = (tripId: Uuid) => api.get<DepartureSheet>(`/api/v1/trips/${tripId}/departure-sheet`)

// ---- cash ----
/** Counterman: omit counterId (own counter). Owner/manager: pass counterId. */
export const getCashPosition = (counterId?: Uuid) => api.get<CashPosition>(`/api/v1/cash/position${qs({ counterId })}`)
export const closeCash = (actualPoisha: number) => api.post<CashClosing>('/api/v1/cash/closings', { actualPoisha })
export const correctClosing = (closingId: Uuid, actualPoisha: number) =>
  api.post<CashClosing>(`/api/v1/cash/closings/${closingId}/corrections`, { actualPoisha })
export const getClosings = (date: LocalDate) => api.get<CashClosing[]>(`/api/v1/cash/closings${qs({ date })}`)

/**
 * Shared TanStack Query keys, so features invalidate each other's data consistently
 * (e.g. after a sale: trips, seatMap(tripId), departureSheet(tripId), cashPosition).
 */
export const qk = {
  trips: (date?: LocalDate) => ['trips', date ?? 'today'] as const,
  trip: (tripId: Uuid) => ['trip', tripId] as const,
  seatMap: (tripId: Uuid, fromSeq?: number, toSeq?: number) =>
    (fromSeq === undefined ? ['seatMap', tripId] : ['seatMap', tripId, fromSeq, toSeq]) as readonly unknown[],
  ticket: (ticketId: Uuid) => ['ticket', ticketId] as const,
  ticketByNo: (ticketNo: string) => ['ticketByNo', ticketNo] as const,
  departureSheet: (tripId: Uuid) => ['departureSheet', tripId] as const,
  cashPosition: (counterId?: Uuid) => ['cashPosition', counterId ?? 'mine'] as const,
  closings: (date: LocalDate) => ['closings', date] as const,
}
