// Stands in for: GET    /api/v1/setup/routes                       (proposed) list routes with stops
// Stands in for: GET    /api/v1/setup/routes/{id}                  (proposed)
// Stands in for: POST   /api/v1/setup/routes                       (proposed) create route + stops
// Stands in for: PUT    /api/v1/setup/routes/{id}                  (proposed) replace name + stops (versioned: sold tickets keep the old stops)
// Stands in for: PATCH  /api/v1/setup/routes/{id} {active}         (proposed)
// Stands in for: DELETE /api/v1/setup/routes/{id}                  (proposed; 409 IN_USE if a schedule uses it)
// Stands in for: POST   /api/v1/setup/routes/{id}/return-route {copyFares}   (proposed) create the reverse route
// Stands in for: GET    /api/v1/setup/stops                        (proposed) shared stop list (decision 8)
// Stands in for: POST   /api/v1/setup/stops, PUT/PATCH/DELETE /api/v1/setup/stops/{id}   (DELETE: 409 IN_USE)
// Stands in for: GET    /api/v1/setup/routes/{id}/fares?coachType=  (proposed) normal and period fares
// Stands in for: PUT    /api/v1/setup/routes/{id}/fares/{coachType}?periodId=   (proposed) replace one whole fare matrix
// Stands in for: GET/POST/PUT/PATCH/DELETE /api/v1/setup/fare-periods[/{id}]     (proposed) special fare periods (decision 5)
// Stands in for: GET    /api/v1/fares/lookup?routeId=&coachType=&from=&to=&date=   (proposed) the fare that applies on a date
import type { Poisha, Uuid } from '../../types'
import { SetupError, delay, invalid, load, newId, notFound, update } from './storage'
import type { CoachType, FarePeriod, SetupFare, SetupRoute, SetupRouteStop, SetupStop } from './types'

/** FAKE network setup: routes, shared stops, fare periods and the fare matrix. Persisted in localStorage. */

export type RouteInput = Omit<SetupRoute, 'id'>

function validateRoute(r: RouteInput, others: SetupRoute[]): SetupRouteStop[] {
  if (!r.name.trim()) invalid('name', 'Route name is required', 'রুটের নাম দিন')
  if (others.some((o) => o.name.trim().toLowerCase() === r.name.trim().toLowerCase()))
    throw new SetupError('DUPLICATE', 'A route with this name exists', 'এই নামে রুট আগেই আছে', 'name')
  if (r.stops.length < 2) invalid('stops', 'A route needs at least 2 stops', 'রুটে অন্তত ২টি স্টপ লাগবে')
  // decision 8: every stop comes from the shared stop list; name/nameBn are copies of it
  const shared = load('stops')
  const stops = r.stops.map((s, i): SetupRouteStop => {
    const st =
      (s.stopId ? shared.find((x) => x.id === s.stopId) : undefined) ??
      shared.find((x) => x.name.toLowerCase() === s.name.trim().toLowerCase())
    if (!st) invalid(`stops.${i}.name`, `Stop ${i + 1}: choose a stop from the stop list`, `স্টপ ${i + 1}: স্টপ তালিকা থেকে একটি স্টপ বাছুন`)
    return { ...s, seq: i + 1, stopId: st.id, name: st.name, nameBn: st.nameBn }
  })
  const seen = new Set<string>()
  stops.forEach((s, i) => {
    if (seen.has(s.stopId!)) invalid(`stops.${i}.name`, `Stop "${s.name}" appears twice`, `"${s.nameBn}" স্টপ দুবার আছে`)
    seen.add(s.stopId!)
    if (!Number.isInteger(s.minutesFromOrigin) || s.minutesFromOrigin < 0)
      invalid(`stops.${i}.minutesFromOrigin`, 'Minutes must be a whole number, 0 or more', 'মিনিট ০ বা তার বেশি পূর্ণসংখ্যা হতে হবে')
    if (i === 0 && s.minutesFromOrigin !== 0) invalid('stops.0.minutesFromOrigin', 'The first stop is minute 0', 'প্রথম স্টপের সময় ০ মিনিট')
    if (i > 0 && s.minutesFromOrigin <= stops[i - 1].minutesFromOrigin)
      invalid(`stops.${i}.minutesFromOrigin`, 'Each stop must be later than the one before', 'প্রতিটি স্টপের সময় আগের স্টপের পরে হতে হবে')
  })
  return stops
}

export async function listRoutes(): Promise<SetupRoute[]> {
  return delay(load('routes'))
}

export async function getRoute(id: Uuid): Promise<SetupRoute> {
  const r = load('routes').find((x) => x.id === id)
  if (!r) notFound('Route', 'রুট')
  return delay(r)
}

export async function createRoute(input: RouteInput): Promise<SetupRoute> {
  const routes = load('routes')
  const created: SetupRoute = { ...input, id: newId(), name: input.name.trim(), stops: validateRoute(input, routes) }
  update('routes', (all) => [...all, created])
  return delay(created)
}

/**
 * Replaces name and stops. Fares for stops that no longer exist are dropped.
 * Decision 1: tickets already sold keep their fare and stops; the real backend versions the route (the fake has no tickets).
 */
export async function updateRoute(id: Uuid, input: RouteInput): Promise<SetupRoute> {
  const routes = load('routes')
  const old = routes.find((r) => r.id === id)
  if (!old) notFound('Route', 'রুট')
  const updated: SetupRoute = {
    ...input,
    id,
    returnOfRouteId: input.returnOfRouteId ?? old.returnOfRouteId ?? null,
    name: input.name.trim(),
    stops: validateRoute(input, routes.filter((r) => r.id !== id)),
  }
  update('routes', (all) => all.map((r) => (r.id === id ? updated : r)))
  update('fares', (all) => all.filter((f) => f.routeId !== id || f.toSeq <= updated.stops.length))
  return delay(updated)
}

export async function setRouteActive(id: Uuid, active: boolean): Promise<SetupRoute> {
  const r = load('routes').find((x) => x.id === id)
  if (!r) notFound('Route', 'রুট')
  const updated = { ...r, active }
  update('routes', (all) => all.map((x) => (x.id === id ? updated : x)))
  return delay(updated)
}

/** 409 IN_USE while a schedule uses the route (deactivate it instead). Deletes the route's fares. */
export async function deleteRoute(id: Uuid): Promise<void> {
  if (load('schedules').some((s) => s.routeId === id))
    throw new SetupError('IN_USE', 'A trip schedule uses this route; deactivate it instead', 'এই রুটে ট্রিপ সূচি আছে; মুছে না দিয়ে বন্ধ করুন')
  update('routes', (all) => all.filter((r) => r.id !== id))
  update('fares', (all) => all.filter((f) => f.routeId !== id))
  return delay(undefined)
}

// ---------- return route (decision 9) ----------

/** "Dhaka - Chattogram" -> "Chattogram - Dhaka"; names without " - " fall back to last - first stop. */
function reverseName(name: string, firstStop: string, lastStop: string): string {
  const parts = name.split(/\s+-\s+/)
  return parts.length > 1 ? [...parts].reverse().join(' - ') : `${lastStop} - ${firstStop}`
}

/** The route that is the reverse of this one, if one exists (either direction of the link). */
export function findReturnRoute(routes: SetupRoute[], routeId: Uuid): SetupRoute | undefined {
  const me = routes.find((r) => r.id === routeId)
  return routes.find((r) => r.returnOfRouteId === routeId || (!!me?.returnOfRouteId && r.id === me.returnOfRouteId))
}

/** Mirror a fare segment on a route with n stops: A->B becomes B->A. */
export const mirrorSeg = (n: number, from: number, to: number): [number, number] => [n + 1 - to, n + 1 - from]

/**
 * Creates the reverse route: stops reversed, travel minutes mirrored (total - minutes), name reversed, returnOfRouteId set.
 * Optionally copies every fare (normal and period) mirrored. The new route is a normal route and stays editable.
 */
export async function createReturnRoute(routeId: Uuid, opts: { copyFares?: boolean } = {}): Promise<SetupRoute> {
  const routes = load('routes')
  const src = routes.find((r) => r.id === routeId)
  if (!src) notFound('Route', 'রুট')
  if (findReturnRoute(routes, routeId))
    throw new SetupError('DUPLICATE', 'This route already has a return route', 'এই রুটের ফেরার রুট আগেই আছে')
  const n = src.stops.length
  const total = src.stops[n - 1].minutesFromOrigin
  const uniq = (base: string) => {
    let name = base
    for (let k = 2; routes.some((r) => r.name.toLowerCase() === name.toLowerCase()); k++) name = `${base} (${k})`
    return name
  }
  const rev = [...src.stops].reverse()
  const created: SetupRoute = {
    id: newId(),
    name: uniq(reverseName(src.name, src.stops[0].name, src.stops[n - 1].name)),
    nameBn: reverseName(src.nameBn, src.stops[0].nameBn, src.stops[n - 1].nameBn),
    active: src.active,
    returnOfRouteId: src.id,
    stops: rev.map((st, i) => ({ ...st, seq: i + 1, minutesFromOrigin: total - st.minutesFromOrigin })),
  }
  update('routes', (all) => [...all, created])
  if (opts.copyFares) {
    const copies = load('fares')
      .filter((f) => f.routeId === routeId)
      .map((f): SetupFare => {
        const [a, b] = mirrorSeg(n, f.fromSeq, f.toSeq)
        return { ...f, routeId: created.id, fromSeq: a, toSeq: b }
      })
    update('fares', (all) => [...all, ...copies])
  }
  return delay(created)
}

// ---------- shared stop list (decision 8) ----------

export type StopInput = Omit<SetupStop, 'id'>

export interface StopUsage {
  routes: number
  counters: number
}

function validateStop(input: StopInput, others: SetupStop[]): StopInput {
  const name = input.name.trim()
  const nameBn = input.nameBn.trim()
  if (!name) invalid('name', 'Stop name (English) is required', 'স্টপের ইংরেজি নাম দিন')
  if (!nameBn) invalid('nameBn', 'Stop name (Bangla) is required', 'স্টপের বাংলা নাম দিন')
  if (others.some((o) => o.name.trim().toLowerCase() === name.toLowerCase()))
    throw new SetupError('DUPLICATE', 'A stop with this name exists', 'এই নামে স্টপ আগেই আছে', 'name')
  return { name, nameBn, active: input.active }
}

export async function listStops(): Promise<SetupStop[]> {
  return delay([...load('stops')].sort((a, b) => a.name.localeCompare(b.name)))
}

/** How many routes and counters use each stop (key = stop id). Counters refer to a stop by name. */
export async function getStopUsage(): Promise<Record<Uuid, StopUsage>> {
  const routes = load('routes')
  const counters = load('counters')
  const out: Record<Uuid, StopUsage> = {}
  for (const st of load('stops')) {
    out[st.id] = {
      routes: routes.filter((r) => r.stops.some((x) => x.stopId === st.id)).length,
      counters: counters.filter((c) => c.stopName.toLowerCase() === st.name.toLowerCase()).length,
    }
  }
  return delay(out)
}

export async function createStop(input: StopInput): Promise<SetupStop> {
  const created: SetupStop = { ...validateStop(input, load('stops')), id: newId() }
  update('stops', (all) => [...all, created])
  return delay(created)
}

/** Renaming copies the new names into every route stop and counter that uses the stop. */
export async function updateStop(id: Uuid, input: StopInput): Promise<SetupStop> {
  const stops = load('stops')
  const old = stops.find((x) => x.id === id)
  if (!old) notFound('Stop', 'স্টপ')
  const updated: SetupStop = { ...validateStop(input, stops.filter((x) => x.id !== id)), id }
  update('stops', (all) => all.map((x) => (x.id === id ? updated : x)))
  update('routes', (all) =>
    all.map((r) => ({ ...r, stops: r.stops.map((x) => (x.stopId === id ? { ...x, name: updated.name, nameBn: updated.nameBn } : x)) })),
  )
  update('counters', (all) => all.map((c) => (c.stopName.toLowerCase() === old.name.toLowerCase() ? { ...c, stopName: updated.name } : c)))
  return delay(updated)
}

export async function setStopActive(id: Uuid, active: boolean): Promise<SetupStop> {
  const st = load('stops').find((x) => x.id === id)
  if (!st) notFound('Stop', 'স্টপ')
  const updated = { ...st, active }
  update('stops', (all) => all.map((x) => (x.id === id ? updated : x)))
  return delay(updated)
}

/** 409 IN_USE while a route or a counter uses the stop (deactivate it instead). */
export async function deleteStop(id: Uuid): Promise<void> {
  const st = load('stops').find((x) => x.id === id)
  if (!st) notFound('Stop', 'স্টপ')
  const used =
    load('routes').some((r) => r.stops.some((x) => x.stopId === id)) ||
    load('counters').some((c) => c.stopName.toLowerCase() === st.name.toLowerCase())
  if (used)
    throw new SetupError('IN_USE', 'A route or counter uses this stop; deactivate it instead', 'কোনো রুট বা কাউন্টার এই স্টপ ব্যবহার করে; মুছে না দিয়ে বন্ধ করুন')
  update('stops', (all) => all.filter((x) => x.id !== id))
  return delay(undefined)
}

/** Active stops of the shared list (English + Bangla), for picking a counter's stop. */
export async function listStopNames(): Promise<{ name: string; nameBn: string }[]> {
  return delay(
    load('stops')
      .filter((x) => x.active)
      .map((x) => ({ name: x.name, nameBn: x.nameBn })),
  )
}

// ---------- fare periods (decision 5) ----------

export type FarePeriodInput = Omit<FarePeriod, 'id'>

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function validatePeriod(p: FarePeriodInput): FarePeriodInput {
  const name = p.name.trim()
  if (!name) invalid('name', 'Period name is required', 'সময়কালের নাম দিন')
  if (!DATE_RE.test(p.from)) invalid('from', 'Choose the first date', 'শুরুর তারিখ দিন')
  if (!DATE_RE.test(p.to)) invalid('to', 'Choose the last date', 'শেষের তারিখ দিন')
  if (p.to < p.from) invalid('to', 'The last date must be on or after the first date', 'শেষ তারিখ শুরুর তারিখের সমান বা পরে হতে হবে')
  return { name, nameBn: p.nameBn.trim() || name, from: p.from, to: p.to, active: p.active }
}

export async function listFarePeriods(): Promise<FarePeriod[]> {
  return delay([...load('farePeriods')].sort((a, b) => a.from.localeCompare(b.from)))
}

export async function createFarePeriod(input: FarePeriodInput): Promise<FarePeriod> {
  const created: FarePeriod = { ...validatePeriod(input), id: newId() }
  update('farePeriods', (all) => [...all, created])
  return delay(created)
}

export async function updateFarePeriod(id: Uuid, input: FarePeriodInput): Promise<FarePeriod> {
  if (!load('farePeriods').some((p) => p.id === id)) notFound('Fare period', 'ভাড়ার সময়কাল')
  const updated: FarePeriod = { ...validatePeriod(input), id }
  update('farePeriods', (all) => all.map((p) => (p.id === id ? updated : p)))
  return delay(updated)
}

export async function setFarePeriodActive(id: Uuid, active: boolean): Promise<FarePeriod> {
  const p = load('farePeriods').find((x) => x.id === id)
  if (!p) notFound('Fare period', 'ভাড়ার সময়কাল')
  const updated = { ...p, active }
  update('farePeriods', (all) => all.map((x) => (x.id === id ? updated : x)))
  return delay(updated)
}

/** Deletes the period and all its fares (deactivate to keep them). */
export async function deleteFarePeriod(id: Uuid): Promise<void> {
  update('farePeriods', (all) => all.filter((p) => p.id !== id))
  update('fares', (all) => all.filter((f) => f.periodId !== id))
  return delay(undefined)
}

// ---------- fares ----------

/** All fares of a route, normal and period (optionally one coach type). Missing segment = no fare set (cannot be sold). */
export async function listFares(routeId: Uuid, coachType?: CoachType): Promise<SetupFare[]> {
  return delay(load('fares').filter((f) => f.routeId === routeId && (!coachType || f.busType === coachType)))
}

export interface FareCell {
  fromSeq: number
  toSeq: number
  /** null = clear this segment */
  amountPoisha: Poisha | null
}

/**
 * Replaces the fare matrix of one route + coach type + table (periodId null = normal fares) with the given cells
 * (null amounts are removed). Decision 1: tickets already sold keep the fare they were sold at (backend: fare versions).
 */
export async function saveFares(
  routeId: Uuid,
  coachType: CoachType,
  cells: FareCell[],
  periodId: Uuid | null = null,
): Promise<SetupFare[]> {
  const route = load('routes').find((r) => r.id === routeId)
  if (!route) notFound('Route', 'রুট')
  if (periodId && !load('farePeriods').some((p) => p.id === periodId)) notFound('Fare period', 'ভাড়ার সময়কাল')
  const n = route.stops.length
  const kept: SetupFare[] = []
  for (const c of cells) {
    if (c.amountPoisha === null) continue
    if (!(c.fromSeq >= 1 && c.fromSeq < c.toSeq && c.toSeq <= n))
      invalid(`${c.fromSeq}-${c.toSeq}`, `Segment ${c.fromSeq}-${c.toSeq} is not on this route`, `${c.fromSeq}-${c.toSeq} অংশটি এই রুটে নেই`)
    if (!Number.isInteger(c.amountPoisha) || c.amountPoisha < 0)
      invalid(`${c.fromSeq}-${c.toSeq}`, 'Fare must be 0 or more', 'ভাড়া ০ বা তার বেশি হতে হবে')
    kept.push({ routeId, busType: coachType, periodId, fromSeq: c.fromSeq, toSeq: c.toSeq, amountPoisha: c.amountPoisha })
  }
  const same = (f: SetupFare) => f.routeId === routeId && f.busType === coachType && (f.periodId ?? null) === periodId
  update('fares', (all) => [...all.filter((f) => !same(f)), ...kept])
  return delay(kept)
}

export interface FareLookup {
  /** null = no fare set for this segment (cannot be sold) */
  amountPoisha: Poisha | null
  source: 'NORMAL' | 'PERIOD' | 'NONE'
  /** the special period whose fare applies (source PERIOD) */
  period: FarePeriod | null
  /** the normal fare of the segment, for comparison */
  normalPoisha: Poisha | null
}

/**
 * The fare that applies for one segment on one date ("YYYY-MM-DD", Asia/Dhaka): an active period covering the date that
 * has a fare for the segment wins (the latest-starting one if several); otherwise the normal fare.
 */
export async function fareFor(routeId: Uuid, coachType: CoachType, fromSeq: number, toSeq: number, date: string): Promise<FareLookup> {
  const fares = load('fares').filter((f) => f.routeId === routeId && f.busType === coachType && f.fromSeq === fromSeq && f.toSeq === toSeq)
  const normal = fares.find((f) => (f.periodId ?? null) === null)?.amountPoisha ?? null
  const periods = load('farePeriods')
    .filter((p) => p.active && p.from <= date && date <= p.to)
    .sort((a, b) => b.from.localeCompare(a.from))
  for (const p of periods) {
    const hit = fares.find((f) => f.periodId === p.id)
    if (hit) return delay({ amountPoisha: hit.amountPoisha, source: 'PERIOD' as const, period: p, normalPoisha: normal })
  }
  return delay({ amountPoisha: normal, source: normal === null ? ('NONE' as const) : ('NORMAL' as const), period: null, normalPoisha: normal })
}
