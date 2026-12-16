/**
 * TypeScript mirrors of the backend JSON (records under backend/src/main/java/com/busfleet/tms/).
 * Conventions: UUIDs and Instants are strings (Instants are UTC ISO-8601); money is poisha (number, 1 taka = 100 poisha).
 * Keep these exactly as the backend sends them; derive UI-friendly shapes elsewhere.
 */

export type Uuid = string
/** UTC ISO-8601 instant, e.g. "2026-12-16T08:30:00Z". Show with the Dhaka helpers in format.ts. */
export type Instant = string
/** Money in poisha. Show with formatTaka / useFormat().taka. */
export type Poisha = number
/** Asia/Dhaka calendar date "YYYY-MM-DD". */
export type LocalDate = string

// ---------- identity (AuthController / AuthService) ----------
export type Role = 'OWNER' | 'MANAGER' | 'COUNTERMAN' | 'SUPERVISOR' | 'AGENT'

/** AuthService.UserView */
export interface UserView {
  id: Uuid
  name: string
  role: Role
  tenantId: Uuid
  counterId: Uuid | null
  locale: string
}

/** POST /api/v1/auth/login body */
export interface LoginRequest {
  phone: string
  password: string
}
/** POST /api/v1/auth/refresh body */
export interface RefreshRequest {
  refreshToken: string
}
/** AuthService.AuthResult: response of login and refresh (refresh rotates the refresh token). */
export interface AuthResult {
  accessToken: string
  refreshToken: string
  user: UserView
}

// ---------- trips (TripController) ----------
export type BusType = 'AC' | 'NON_AC'
export type TripStatus = 'SCHEDULED' | 'DEPARTED' | 'CANCELLED'

/** GET /api/v1/trips?date=YYYY-MM-DD (default: today in Dhaka) -> TripSummary[] */
export interface TripSummary {
  id: Uuid
  routeName: string
  departsAt: Instant
  busRegistrationNo: string
  busType: BusType
  status: TripStatus
  seatsTotal: number
  seatsSold: number
}

/** GET /api/v1/trips/{id} -> TripDetail */
export interface TripDetail {
  id: Uuid
  routeName: string
  departsAt: Instant
  status: TripStatus
  bus: BusInfo
  stops: StopInfo[]
  layout: LayoutInfo
  segmentResaleEnabled: boolean
}
export interface BusInfo {
  id: Uuid
  registrationNo: string
  busType: BusType
}
/** seq is the route stop number (Dhaka-Chattogram: 1 Dhaka, 2 Cumilla, 3 Feni, 4 Chattogram). */
export interface StopInfo {
  seq: number
  name: string
  nameBn: string
  departsAt: Instant
}
export interface LayoutInfo {
  rows: number
  cols: number
  seats: SeatInfo[]
}
export interface SeatInfo {
  seatNo: string
  row: number
  col: number
}

// ---------- seats and holds (SeatController) ----------
export type SeatState = 'FREE' | 'HELD_BY_ME' | 'HELD' | 'SOLD'

/** GET /api/v1/trips/{id}/seats?fromSeq=&toSeq= -> SeatMap */
export interface SeatMap {
  tripId: Uuid
  fromSeq: number
  toSeq: number
  seats: SeatStateEntry[]
}
export interface SeatStateEntry {
  seatNo: string
  state: SeatState
}

/** POST /api/v1/trips/{id}/holds body */
export interface HoldRequest {
  seatNo: string
  fromSeq: number
  toSeq: number
}
/** SeatService.Hold (201). Release with DELETE /api/v1/holds/{allocationId} (204). */
export interface Hold {
  allocationId: Uuid
  expiresAt: Instant
}

// ---------- tickets (TicketController) ----------
/**
 * POST /api/v1/tickets body (TicketService.SellRequest).
 * Either sell from a hold (allocationId) or directly (tripId + seatNo + fromSeq + toSeq).
 */
export interface SellRequest {
  allocationId?: Uuid
  tripId?: Uuid
  seatNo?: string
  fromSeq?: number
  toSeq?: number
  passengerName: string
  passengerPhone?: string
}

export type TicketStatus = 'SOLD' | 'CANCELLED' | (string & {})

/** Ticket: response of POST /api/v1/tickets (201), GET /api/v1/tickets/{id}, GET /api/v1/tickets?ticketNo= */
export interface Ticket {
  id: Uuid
  ticketNo: string
  tripId: Uuid
  seatNo: string
  fromSeq: number
  toSeq: number
  /** English stop name; Bangla name is in TripDetail.stops[].nameBn */
  boardingStop: string
  droppingStop: string
  boardingDepartsAt: Instant
  passengerName: string
  passengerPhone: string | null
  farePoisha: Poisha
  counterName: string
  soldAt: Instant
  status: TicketStatus
}

/** POST /api/v1/tickets/{id}/cancel body (reason optional, max 200 chars). */
export interface CancelRequest {
  reason?: string
}
/** Refund: response of cancel. */
export interface Refund {
  id: Uuid
  ticketId: Uuid
  ticketNo: string
  percent: number
  amountPoisha: Poisha
  createdAt: Instant
}

// ---------- departure sheet (DepartureSheetController) ----------
/** GET /api/v1/trips/{id}/departure-sheet -> DepartureSheet */
export interface DepartureSheet {
  tripId: Uuid
  routeName: string
  departsAt: Instant
  busRegistrationNo: string
  driverName: string | null
  supervisorName: string | null
  printedAt: Instant
  lines: DepartureSheetLine[]
  totalsByCounter: CounterTotal[]
  emptySeatSegments: number
  totalTickets: number
  totalFarePoisha: Poisha
}
export interface DepartureSheetLine {
  seatNo: string
  passengerName: string
  passengerPhone: string | null
  boardingStop: string
  droppingStop: string
  counterName: string
  farePoisha: Poisha
}
export interface CounterTotal {
  counterName: string
  tickets: number
  farePoisha: Poisha
}

// ---------- cash (CashController) ----------
/** GET /api/v1/cash/position[?counterId=] -> CashPosition (counterman: own counter; owner/manager pass counterId). */
export interface CashPosition {
  counterId: Uuid
  counterName: string
  periodStart: Instant
  salesPoisha: Poisha
  refundsPoisha: Poisha
  /** may be negative */
  expectedPoisha: Poisha
  ticketCount: number
  refundCount: number
}

/** POST /api/v1/cash/closings and POST /api/v1/cash/closings/{id}/corrections body */
export interface ClosingRequest {
  actualPoisha: Poisha
}
/**
 * CashClosing: response of close (201) / correction (201); GET /api/v1/cash/closings?date=YYYY-MM-DD -> CashClosing[].
 * Note: no counter name here, only counterId.
 */
export interface CashClosing {
  id: Uuid
  counterId: Uuid
  periodStart: Instant
  periodEnd: Instant
  expectedPoisha: Poisha
  actualPoisha: Poisha
  differencePoisha: Poisha
  supersedesId: Uuid | null
}

// ---------- errors (common/ApiError, common/ErrorCode) ----------
export type ErrorCode =
  | 'SEAT_TAKEN'
  | 'HOLD_NOT_YOURS'
  | 'HOLD_NOT_ACTIVE'
  | 'SALES_CLOSED'
  | 'TRIP_DEPARTED'
  | 'ALREADY_CANCELLED'
  | 'ALREADY_CORRECTED'
  | 'INVALID_SEGMENT'
  | 'VALIDATION'
  | 'NOT_FOUND'
  | 'FORBIDDEN'
  | 'UNAUTHORIZED'
  | 'INTERNAL'

/** Body of every error response. */
export interface ApiErrorBody {
  code: ErrorCode | string
  message: string
}
