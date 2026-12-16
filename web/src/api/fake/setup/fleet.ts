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
// Stands in for: GET    /api/v1/setup/schedules/preview?from=&days= (proposed) trips the generator would create
import type { Uuid } from '../../types'
import { SetupError, TIME_RE, delay, invalid, load, newId, notFound, update } from './storage'
import type { DayOfWeek, GeneratedTripPreview, SeatLayout, SetupBus, TripSchedule } from './types'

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
  const nos = new Set<string>()
  const cells = new Set<string>()
  for (const s of l.seats) {
    const no = s.seatNo.trim().toUpperCase()
    if (!/^[A-Z0-9]{1,4}$/.test(no)) invalid('seats', `Seat number "${s.seatNo}" is not valid (1-4 letters/digits)`, `আসন নম্বর "${s.seatNo}" ঠিক নয়`)
    if (nos.has(no)) invalid('seats', `Seat ${no} appears twice`, `আসন ${no} দুবার আছে`)
    nos.add(no)
    if (s.row < 1 || s.row > l.rows || s.col < 1 || s.col > l.cols) invalid('seats', `Seat ${no} is outside the grid`, `আসন ${no} গ্রিডের বাইরে`)
    const cell = `${s.row}:${s.col}`
    if (cells.has(cell)) invalid('seats', 'Two seats in one place', 'একই জায়গায় দুটি আসন')
    cells.add(cell)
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
  const created: SeatLayout = { ...input, id: newId(), name: input.name.trim(), seats: input.seats.map((s) => ({ ...s, seatNo: s.seatNo.trim().toUpperCase() })) }
  update('layouts', (all) => [...all, created])
  return delay(created)
}

/** Note: the real backend must refuse (or version) seat changes on a layout that already has sold tickets. */
export async function updateLayout(id: Uuid, input: LayoutInput): Promise<SeatLayout> {
  const all = load('layouts')
  if (!all.some((l) => l.id === id)) notFound('Seat layout', 'আসন লেআউট')
  validateLayout(input, all.filter((l) => l.id !== id))
  const updated: SeatLayout = { ...input, id, name: input.name.trim(), seats: input.seats.map((s) => ({ ...s, seatNo: s.seatNo.trim().toUpperCase() })) }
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
  if (b.busType !== 'AC' && b.busType !== 'NON_AC') invalid('busType', 'Choose a coach type', 'কোচের ধরন বাছুন')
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

function validateSchedule(s: ScheduleInput): void {
  if (!load('routes').some((r) => r.id === s.routeId)) invalid('routeId', 'Choose a route', 'রুট বাছুন')
  if (!TIME_RE.test(s.departureTime)) invalid('departureTime', 'Time must be HH:mm', 'সময় ঘণ্টা:মিনিট (HH:mm) হতে হবে')
  if (s.daysOfWeek.length === 0) invalid('daysOfWeek', 'Pick at least one day', 'অন্তত একটি দিন বাছুন')
  if (s.daysOfWeek.some((d) => !Number.isInteger(d) || d < 1 || d > 7)) invalid('daysOfWeek', 'Invalid day', 'দিন ঠিক নয়')
  if (!load('buses').some((b) => b.id === s.busId)) invalid('busId', 'Choose a bus', 'বাস বাছুন')
}

function normalizeSchedule(s: ScheduleInput): ScheduleInput {
  return { ...s, daysOfWeek: [...new Set(s.daysOfWeek)].sort((a, b) => a - b) }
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
  if (!load('schedules').some((s) => s.id === id)) notFound('Schedule', 'ট্রিপ সূচি')
  validateSchedule(input)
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

/**
 * Trips the active schedules would generate for `days` days from `from` (Asia/Dhaka "YYYY-MM-DD"),
 * skipping inactive buses and routes. busConflict = the same bus is still on the road from another trip that day.
 */
export async function previewTrips(from: string, days: number): Promise<GeneratedTripPreview[]> {
  const routes = new Map(load('routes').map((r) => [r.id, r]))
  const buses = new Map(load('buses').map((b) => [b.id, b]))
  const out: GeneratedTripPreview[] = []
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i)
    const dow = isoDayOfWeek(date)
    const today = load('schedules').filter(
      (s) => s.active && s.daysOfWeek.includes(dow) && routes.get(s.routeId)?.active && buses.get(s.busId)?.active,
    )
    const span = (s: TripSchedule) => {
      const stops = routes.get(s.routeId)?.stops ?? []
      const start = toMinutes(s.departureTime)
      return [start, start + (stops[stops.length - 1]?.minutesFromOrigin ?? 0)] as const
    }
    for (const s of today) {
      const [a1, a2] = span(s)
      const busConflict = today.some((o) => {
        if (o.id === s.id || o.busId !== s.busId) return false
        const [b1, b2] = span(o)
        return a1 < b2 && b1 < a2
      })
      out.push({ scheduleId: s.id, date, departureTime: s.departureTime, routeId: s.routeId, busId: s.busId, busConflict })
    }
  }
  out.sort((a, b) => a.date.localeCompare(b.date) || a.departureTime.localeCompare(b.departureTime))
  return delay(out)
}
