import type { BusType, Poisha, Role, Uuid } from '../../types'

/**
 * Types of the FAKE setup store (src/api/fake/setup/). Shaped like the JSON a future setup API would return.
 * Names follow the DB tables in backend V1/V2/V3/V7 migrations; fields the DB does not have yet are marked "NEW".
 * Money is poisha, like the real API.
 */

// ---------- org (tenant, counter, app_user, policy) ----------

/** tenant row + NEW profile fields. Stands in for: GET/PUT /api/v1/setup/operator */
export interface OperatorProfile {
  name: string
  nameBn: string
  /** tenant.ticket_prefix, 2-4 capital letters (unique across operators) */
  ticketPrefix: string
  /** NEW */ phone: string
  /** NEW */ address: string
  /** NEW */ addressBn: string
  /** NEW: data URL of an uploaded logo, or null (placeholder shown) */
  logoDataUrl: string | null
  /** NEW: printed at the bottom of the 80mm ticket */
  ticketFooter: string
  /** NEW */ ticketFooterBn: string
  /** NEW: SMS sender id / masking name (max 11 chars, A-Z 0-9 space) */
  smsSenderName: string
}

/** counter row (+ NEW nameBn, phone, active). Stands in for: /api/v1/setup/counters */
export interface SetupCounter {
  id: Uuid
  name: string
  /** NEW */ nameBn: string
  /** counter.stop_name: a route stop name (English, as in route_stop.stop_name) */
  stopName: string
  /** NEW */ phone: string
  /** NEW */ active: boolean
}

/** app_user row without password. Stands in for: /api/v1/setup/users */
export interface StaffUser {
  id: Uuid
  name: string
  /** 11 digits, starts with 01; unique (it is the login) */
  phone: string
  role: Role
  /** required for COUNTERMAN, null otherwise */
  counterId: Uuid | null
  active: boolean
  /** NEW: when the owner last reset the password (fake: the new password is always shown once) */
  passwordResetAt: string | null
}

/** cancellation_policy row. minMinutesBefore <= t < maxMinutesBefore (null = no upper bound) -> refundPercent. */
export interface RefundBand {
  minMinutesBefore: number
  maxMinutesBefore: number | null
  refundPercent: number
}

/** cancellation_policy rows + tenant settings columns. Stands in for: GET/PUT /api/v1/setup/policy */
export interface SetupPolicy {
  /** ordered from the largest minMinutesBefore down to 0 */
  refundBands: RefundBand[]
  /** tenant.hold_minutes (default 5) */
  holdMinutes: number
  /**
   * NEW: stop selling this many minutes before the bus leaves the boarding stop.
   * Today the backend closes sales exactly at departure from the boarding stop (SeatService.requireSalesOpen), i.e. 0.
   */
  salesCloseMinutesBefore: number
  /** NEW: a cash closing short by more than this is flagged (backend has no tolerance today: 0) */
  cashShortfallTolerancePoisha: Poisha
  /** tenant.quota_cutoff_minutes (default 120): counter quotas are released this long before departure */
  quotaCutoffMinutes: number
  /** tenant.refund_approval_limit_poisha (default 1000 taka): refunds above need manager approval */
  refundApprovalLimitPoisha: Poisha
}

// ---------- network (route, route_stop, fare) ----------

/** route_stop row */
export interface SetupRouteStop {
  /** 1-based, in travel order */
  seq: number
  name: string
  nameBn: string
  /** minutes after the bus leaves stop 1; stop 1 is 0, strictly increasing */
  minutesFromOrigin: number
}

/** route row + its stops. Stands in for: /api/v1/setup/routes */
export interface SetupRoute {
  id: Uuid
  name: string
  /** NEW */ nameBn: string
  /** NEW */ active: boolean
  stops: SetupRouteStop[]
}

/** fare row: price for one segment (fromSeq < toSeq) of a route for one coach type. */
export interface SetupFare {
  routeId: Uuid
  busType: BusType
  fromSeq: number
  toSeq: number
  amountPoisha: Poisha
}

// ---------- fleet (seat_layout, seat, bus, NEW schedule) ----------

/** seat row: seatNo like "A1"; row/col 1-based grid position */
export interface LayoutSeat {
  seatNo: string
  row: number
  col: number
}

/** seat_layout row + seats. Stands in for: /api/v1/setup/layouts */
export interface SeatLayout {
  id: Uuid
  name: string
  rows: number
  cols: number
  /** NEW: draw the aisle after this column (2 for 2+2); 0 = no aisle */
  aisleAfterCol: number
  /** grid cells that hold a seat; a cell without a seat is empty space */
  seats: LayoutSeat[]
}

/** bus row (+ NEW name, active). Stands in for: /api/v1/setup/buses */
export interface SetupBus {
  id: Uuid
  registrationNo: string
  busType: BusType
  layoutId: Uuid
  /** NEW: short name shown to staff, e.g. "Bus 1" */
  name: string
  /** NEW */ active: boolean
}

/** ISO day of week: 1 = Monday ... 7 = Sunday */
export type DayOfWeek = 1 | 2 | 3 | 4 | 5 | 6 | 7

/** NEW table: a recurring departure that generates trips. Stands in for: /api/v1/setup/schedules */
export interface TripSchedule {
  id: Uuid
  routeId: Uuid
  /** "HH:mm", Asia/Dhaka, departure from stop 1 */
  departureTime: string
  daysOfWeek: DayOfWeek[]
  busId: Uuid
  active: boolean
}

/** One trip the schedule would create. Stands in for: GET /api/v1/setup/schedules/preview?from=&days= */
export interface GeneratedTripPreview {
  scheduleId: Uuid
  /** Asia/Dhaka "YYYY-MM-DD" */
  date: string
  departureTime: string
  routeId: Uuid
  busId: Uuid
  /** another schedule already uses this bus within its route's travel time on that day */
  busConflict: boolean
}

/** Counts for the /setup overview. */
export interface SetupSummary {
  routes: number
  fares: number
  buses: number
  layouts: number
  schedules: number
  counters: number
  users: number
  refundBands: number
}
