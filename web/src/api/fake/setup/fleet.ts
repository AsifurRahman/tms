// Stands in for: GET    /api/v1/setup/layouts                      (proposed) seat layouts with seats
// Stands in for: GET    /api/v1/setup/layouts/{id}                 (proposed)
// Stands in for: POST   /api/v1/setup/layouts                      (proposed)
// Stands in for: PUT    /api/v1/setup/layouts/{id}                 (proposed)
// Stands in for: DELETE /api/v1/setup/layouts/{id}                 (proposed; 409 IN_USE if a bus uses it)
// Stands in for: GET    /api/v1/setup/buses                        (proposed)
// Stands in for: POST   /api/v1/setup/buses                        (proposed)
// Stands in for: PUT    /api/v1/setup/buses/{id}                   (proposed)
// Stands in for: PATCH  /api/v1/setup/buses/{id} {active}          (proposed)
// Stands in for: DELETE /api/v1/setup/buses/{id}                   (proposed; 409 IN_USE if a schedule uses it)
// Stands in for: GET    /api/v1/setup/schedules                    (proposed, NEW table trip_schedule)
// Stands in for: POST   /api/v1/setup/schedules                    (proposed)
// Stands in for: PUT    /api/v1/setup/schedules/{id}               (proposed)
// Stands in for: PATCH  /api/v1/setup/schedules/{id} {active}      (proposed)
// Stands in for: DELETE /api/v1/setup/schedules/{id}               (proposed)
// Stands in for: GET    /api/v1/setup/schedules/preview?from=&days= (proposed) trips the generator would create, with bus-location warnings and crew
// Stands in for: GET    /api/v1/setup/crew                         (read-only here; the crew screens own editing)
// Stands in for: PUT    /api/v1/trips/{id}/crew                    (proposed) swap driver/supervisor for ONE day's trip (managers may)
import type { Uuid } from '../../types'
import { SetupError, TIME_RE, delay, invalid, load, newId, notFound, update } from './storage'
import type { CoachType, CrewMember, DayOfWeek, GeneratedTripPreview, SeatLayout, SetupBus, TripCrewOverride, TripSchedule } from './types'

const COACH_TYPE_LIST: CoachType[] = ['NON_AC', 'AC', 'BUSINESS', 'SLEEPER', 'DOUBLE_DECK_SLEEPER']

export { generateSeats } from './seed'

/** FAKE fleet setup: seat layouts, buses and recurring trip schedules. Persisted in localStorage. */

// ---------- seat layouts ----------

export type LayoutInput = Omit<SeatLayout, 'id'>

function validateLayout(l: LayoutInput, others: SeatLayout[]): void {
  if (!l.name.trim()) invalid('name', 'Layout name is required', 'লেআউটের নাম দিন')
  if (others.some((o) => o.name.trim().toLowerCase() === l.name.trim().toLowerCase()))
    throw new SetupError('DUPLICATE', 'A layout with this name exists', 'এই নামে লেআউট আগেই আছে', 'name')
  if (!Number.isInteger(l.rows) || l.rows < 1 || l.rows > 26) invalid('rows', 'Rows must be 1-26', 'সারি ১-২৬ হতে হবে')
  if (!Number.isInteger(l.cols) || l.cols < 1 || l.cols > 6) invalid('cols', 'Columns must be 1-6', 'কলাম ১-৬ হতে হবে')
  if (l.aisleAfterCol < 0 || l.aisleAfterCol >= l.cols) invalid('aisleAfterCol', 'Aisle position is outside the grid', 'আইলের জায়গা গ্রিডের বাইরে')
  if (l.seats.length === 0) invalid('seats', 'A layout needs at least one seat', 'লেআউটে অন্তত ১টি আসন লাগবে')
  const decks = l.decks ?? 1
  if (decks !== 1 && decks !== 2) invalid('decks', 'A layout has 1 or 2 decks', 'লেআউটে ১ বা ২টি ডেক হতে পারে')
  const nos = new Set<string>()
  const cells = new Set<string>()
  for (const s of l.seats) {
    const no = s.seatNo.trim().toUpperCase()
    if (!/^[A-Z0-9]{1,4}$/.test(no)) invalid('seats', `Seat number "${s.seatNo}" is not valid (1-4 letters/digits)`, `আসন নম্বর "${s.seatNo}" ঠিক নয়`)
    if (nos.has(no)) invalid('seats', `Seat ${no} appears twice`, `আসন ${no} দুবার আছে`)
    nos.add(no)
    const deck = s.deck ?? 1
    if (deck > decks || (deck !== 1 && deck !== 2)) invalid('seats', `Seat ${no} is on a deck the layout does not have`, `আসন ${no} এমন ডেকে যা লেআউটে নেই`)
    if (s.kind && s.kind !== 'SEAT' && s.kind !== 'BERTH') invalid('seats', `Seat ${no} has an unknown kind`, `আসন ${no} এর ধরন ঠিক নয়`)
    if (s.row < 1 || s.row > l.rows || s.col < 1 || s.col > l.cols) invalid('seats', `Seat ${no} is outside the grid`, `আসন ${no} গ্রিডের বাইরে`)
    const cell = `${deck}:${s.row}:${s.col}` // each deck has its own grid: one seat per cell PER deck
    if (cells.has(cell)) invalid('seats', `Two seats in one place on deck ${deck}`, `ডেক ${deck}-এ একই জায়গায় দুটি আসন`)
    cells.add(cell)
  }
}

function normalizeLayout(id: Uuid, input: LayoutInput): SeatLayout {
  return {
    ...input,
    id,
    name: input.name.trim(),
    decks: input.decks ?? 1,
    seats: input.seats.map((s) => ({ ...s, seatNo: s.seatNo.trim().toUpperCase(), deck: s.deck ?? 1, kind: s.kind ?? 'SEAT' })),
  }
}

export async function listLayouts(): Promise<SeatLayout[]> {
  return delay(load('layouts'))
}

export async function getLayout(id: Uuid): Promise<SeatLayout> {
  const l = load('layouts').find((x) => x.id === id)
  if (!l) notFound('Seat layout', 'আসন লেআউট')
  return delay(l)
}

export async function createLayout(input: LayoutInput): Promise<SeatLayout> {
  validateLayout(input, load('layouts'))
  const created = normalizeLayout(newId(), input)
  update('layouts', (all) => [...all, created])
  return delay(created)
}

/** Owner decision 1: the real backend VERSIONS the layout; tickets already sold keep their seat, new sales and unsold trips use the new version. */
export async function updateLayout(id: Uuid, input: LayoutInput): Promise<SeatLayout> {
  const all = load('layouts')
  if (!all.some((l) => l.id === id)) notFound('Seat layout', 'আসন লেআউট')
  validateLayout(input, all.filter((l) => l.id !== id))
  const updated = normalizeLayout(id, input)
  update('layouts', (ls) => ls.map((l) => (l.id === id ? updated : l)))
  return delay(updated)
}

export async function deleteLayout(id: Uuid): Promise<void> {
  if (load('buses').some((b) => b.layoutId === id))
    throw new SetupError('IN_USE', 'A bus uses this layout', 'এই লেআউট কোনো বাসে ব্যবহার হচ্ছে')
  update('layouts', (all) => all.filter((l) => l.id !== id))
  return delay(undefined)
}

// ---------- buses ----------

export type BusInput = Omit<SetupBus, 'id'>

function validateBus(b: BusInput, others: SetupBus[]): void {
  if (!b.registrationNo.trim()) invalid('registrationNo', 'Registration number is required', 'রেজিস্ট্রেশন নম্বর দিন')
  if (others.some((o) => o.registrationNo.trim().toUpperCase() === b.registrationNo.trim().toUpperCase()))
    throw new SetupError('DUPLICATE', 'A bus with this registration exists', 'এই রেজিস্ট্রেশনের বাস আগেই আছে', 'registrationNo')
  if (!COACH_TYPE_LIST.includes(b.busType)) invalid('busType', 'Choose a coach type', 'কোচের ধরন বাছুন')
  if (!load('layouts').some((l) => l.id === b.layoutId)) invalid('layoutId', 'Choose a seat layout', 'আসন লেআউট বাছুন')
}

export async function listBuses(): Promise<SetupBus[]> {
  return delay(load('buses'))
}

export async function createBus(input: BusInput): Promise<SetupBus> {
  validateBus(input, load('buses'))
  const created: SetupBus = { ...input, id: newId(), registrationNo: input.registrationNo.trim().toUpperCase() }
  update('buses', (all) => [...all, created])
  return delay(created)
}

export async function updateBus(id: Uuid, input: BusInput): Promise<SetupBus> {
  const all = load('buses')
  if (!all.some((b) => b.id === id)) notFound('Bus', 'বাস')
  validateBus(input, all.filter((b) => b.id !== id))
  const updated: SetupBus = { ...input, id, registrationNo: input.registrationNo.trim().toUpperCase() }
  const clash = load('schedules').some((s) => s.busId === id && (s.coachType ?? all.find((b) => b.id === id)!.busType) !== updated.busType)
  if (clash) throw new SetupError('IN_USE', 'A trip schedule of another coach type uses this bus', 'অন্য ধরনের কোচের একটি ট্রিপ সূচিতে এই বাস আছে', 'busType')
  update('buses', (bs) => bs.map((b) => (b.id === id ? updated : b)))
  return delay(updated)
}

export async function setBusActive(id: Uuid, active: boolean): Promise<SetupBus> {
  const b = load('buses').find((x) => x.id === id)
  if (!b) notFound('Bus', 'বাস')
  const updated = { ...b, active }
  update('buses', (all) => all.map((x) => (x.id === id ? updated : x)))
  return delay(updated)
}

export async function deleteBus(id: Uuid): Promise<void> {
  if (load('schedules').some((s) => s.busId === id))
    throw new SetupError('IN_USE', 'A trip schedule uses this bus; deactivate it instead', 'এই বাস ট্রিপ সূচিতে আছে; মুছে না দিয়ে বন্ধ করুন')
  update('buses', (all) => all.filter((b) => b.id !== id))
  return delay(undefined)
}

// ---------- recurring trip schedules ----------

export type ScheduleInput = Omit<TripSchedule, 'id'>

function crewProblem(id: Uuid | null | undefined, role: CrewMember['role'], field: string, previous: Uuid | null | undefined): void {
  if (!id) return
  const m = load('crew').find((x) => x.id === id)
  if (!m || m.role !== role)
    invalid(field, `Choose ${role === 'DRIVER' ? 'a driver' : 'a supervisor'} from the crew list`, role === 'DRIVER' ? 'ক্রু তালিকা থেকে চালক বাছুন' : 'ক্রু তালিকা থেকে সুপারভাইজার বাছুন')
  if (!m.active && id !== previous) invalid(field, `${m.name} is inactive`, `${m.nameBn || m.name} এখন চালু নেই`)
}

function validateSchedule(s: ScheduleInput, existing?: TripSchedule): void {
  if (!load('routes').some((r) => r.id === s.routeId)) invalid('routeId', 'Choose a route', 'রুট বাছুন')
  if (!TIME_RE.test(s.departureTime)) invalid('departureTime', 'Time must be HH:mm', 'সময় ঘণ্টা:মিনিট (HH:mm) হতে হবে')
  if (s.daysOfWeek.length === 0) invalid('daysOfWeek', 'Pick at least one day', 'অন্তত একটি দিন বাছুন')
  if (s.daysOfWeek.some((d) => !Number.isInteger(d) || d < 1 || d > 7)) invalid('daysOfWeek', 'Invalid day', 'দিন ঠিক নয়')
  if (!s.coachType || !COACH_TYPE_LIST.includes(s.coachType)) invalid('coachType', 'Choose a coach type', 'কোচের ধরন বাছুন')
  const bus = load('buses').find((b) => b.id === s.busId)
  if (!bus) invalid('busId', 'Choose a bus', 'বাস বাছুন')
  if (bus.busType !== s.coachType)
    invalid('busId', `${bus.name} is a ${bus.busType} bus; this schedule is ${s.coachType}`, `${bus.name} এই ধরনের কোচ নয়; সূচির ধরনের বাস বাছুন`)
  crewProblem(s.defaultDriverId, 'DRIVER', 'defaultDriverId', existing?.defaultDriverId)
  crewProblem(s.defaultSupervisorId, 'SUPERVISOR', 'defaultSupervisorId', existing?.defaultSupervisorId)
}

function normalizeSchedule(s: ScheduleInput): ScheduleInput {
  return { ...s, daysOfWeek: [...new Set(s.daysOfWeek)].sort((a, b) => a - b), defaultDriverId: s.defaultDriverId ?? null, defaultSupervisorId: s.defaultSupervisorId ?? null }
}

export async function listSchedules(): Promise<TripSchedule[]> {
  return delay(load('schedules').sort((a, b) => a.departureTime.localeCompare(b.departureTime)))
}

export async function createSchedule(input: ScheduleInput): Promise<TripSchedule> {
  validateSchedule(input)
  const created: TripSchedule = { ...normalizeSchedule(input), id: newId() }
  update('schedules', (all) => [...all, created])
  return delay(created)
}

export async function updateSchedule(id: Uuid, input: ScheduleInput): Promise<TripSchedule> {
  const existing = load('schedules').find((s) => s.id === id)
  if (!existing) notFound('Schedule', 'ট্রিপ সূচি')
  validateSchedule(input, existing)
  const updated: TripSchedule = { ...normalizeSchedule(input), id }
  update('schedules', (all) => all.map((s) => (s.id === id ? updated : s)))
  return delay(updated)
}

export async function setScheduleActive(id: Uuid, active: boolean): Promise<TripSchedule> {
  const s = load('schedules').find((x) => x.id === id)
  if (!s) notFound('Schedule', 'ট্রিপ সূচি')
  const updated = { ...s, active }
  update('schedules', (all) => all.map((x) => (x.id === id ? updated : x)))
  return delay(updated)
}

export async function deleteSchedule(id: Uuid): Promise<void> {
  update('schedules', (all) => all.filter((s) => s.id !== id))
  update('tripCrew', (all) => all.filter((c) => c.scheduleId !== id))
  return delay(undefined)
}

/** ISO day of week (1 = Mon .. 7 = Sun) of a "YYYY-MM-DD" date. */
export function isoDayOfWeek(date: string): DayOfWeek {
  const d = new Date(`${date}T12:00:00Z`).getUTCDay()
  return (d === 0 ? 7 : d) as DayOfWeek
}

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

// ---------- crew (read-only here) and one-day crew swaps ----------

/** Crew list for the schedule form and the preview. The crew screens (org) own editing it. */
export async function listFleetCrew(): Promise<CrewMember[]> {
  return delay(load('crew'))
}

export async function listTripCrewOverrides(): Promise<TripCrewOverride[]> {
  return delay(load('tripCrew'))
}

/**
 * Swap driver/supervisor for ONE day's trip of a schedule (owner decision 6; a manager may do this).
 * Passing the schedule's own defaults removes the override.
 * Stands in for: PUT /api/v1/trips/{id}/crew
 */
export async function saveTripCrewOverride(input: TripCrewOverride): Promise<void> {
  const sched = load('schedules').find((s) => s.id === input.scheduleId)
  if (!sched) notFound('Schedule', 'ট্রিপ সূচি')
  const prev = load('tripCrew').find((c) => c.scheduleId === input.scheduleId && c.date === input.date)
  crewProblem(input.driverId, 'DRIVER', 'driverId', prev?.driverId)
  crewProblem(input.supervisorId, 'SUPERVISOR', 'supervisorId', prev?.supervisorId)
  const isDefault = (input.driverId ?? null) === (sched.defaultDriverId ?? null) && (input.supervisorId ?? null) === (sched.defaultSupervisorId ?? null)
  update('tripCrew', (all) => {
    const rest = all.filter((c) => !(c.scheduleId === input.scheduleId && c.date === input.date))
    return isDefault ? rest : [...rest, { scheduleId: input.scheduleId, date: input.date, driverId: input.driverId ?? null, supervisorId: input.supervisorId ?? null }]
  })
  return delay(undefined)
}

const LOOKBACK_DAYS = 7

/**
 * Trips the active schedules would generate for `days` days from `from` (Asia/Dhaka "YYYY-MM-DD"),
 * skipping inactive buses and routes.
 *  - busConflict: the same bus is still on the road for another trip (checked on one timeline across days).
 *  - locationWarning (decision 2): each bus is followed through time; its previous trip ended at the LAST stop of that
 *    route, and this trip starts somewhere else. The week before `from` is generated too so the first trips have a predecessor.
 *  - crew: the schedule default, or the one-day override (crewOverridden).
 */
export async function previewTrips(from: string, days: number): Promise<GeneratedTripPreview[]> {
  const routes = new Map(load('routes').map((r) => [r.id, r]))
  const buses = new Map(load('buses').map((b) => [b.id, b]))
  const overrides = load('tripCrew')
  const schedules = load('schedules')
  interface T {
    s: TripSchedule
    date: string
    start: number
    end: number
    dayIndex: number
  }
  const all: T[] = []
  for (let i = -LOOKBACK_DAYS; i < days; i++) {
    const date = addDays(from, i)
    const dow = isoDayOfWeek(date)
    for (const s of schedules) {
      if (!s.active || !s.daysOfWeek.includes(dow) || !routes.get(s.routeId)?.active || !buses.get(s.busId)?.active) continue
      const stops = routes.get(s.routeId)?.stops ?? []
      const start = i * 1440 + toMinutes(s.departureTime)
      all.push({ s, date, start, end: start + (stops[stops.length - 1]?.minutesFromOrigin ?? 0), dayIndex: i })
    }
  }
  all.sort((a, b) => a.start - b.start)

  const place = (routeId: Uuid, last: boolean) => {
    const stops = routes.get(routeId)?.stops ?? []
    const st = last ? stops[stops.length - 1] : stops[0]
    return { key: st?.stopId ?? st?.name ?? '', name: st?.name ?? '' }
  }
  const lastByBus = new Map<Uuid, T>()
  const out: GeneratedTripPreview[] = []
  for (const t of all) {
    const prev = lastByBus.get(t.s.busId)
    let locationWarning: GeneratedTripPreview['locationWarning'] = null
    if (prev) {
      const at = place(prev.s.routeId, true)
      const startsAt = place(t.s.routeId, false)
      if (at.key !== startsAt.key) locationWarning = { busIsAt: at.name, tripStartsAt: startsAt.name }
    }
    lastByBus.set(t.s.busId, t)
    if (t.dayIndex < 0) continue
    const busConflict = all.some((o) => o !== t && o.s.busId === t.s.busId && t.start < o.end && o.start < t.end)
    const ov = overrides.find((c) => c.scheduleId === t.s.id && c.date === t.date)
    out.push({
      scheduleId: t.s.id,
      date: t.date,
      departureTime: t.s.departureTime,
      routeId: t.s.routeId,
      busId: t.s.busId,
      busConflict,
      locationWarning,
      driverId: ov ? ov.driverId : (t.s.defaultDriverId ?? null),
      supervisorId: ov ? ov.supervisorId : (t.s.defaultSupervisorId ?? null),
      crewOverridden: !!ov,
    })
  }
  out.sort((a, b) => a.date.localeCompare(b.date) || a.departureTime.localeCompare(b.departureTime))
  return delay(out)
}
