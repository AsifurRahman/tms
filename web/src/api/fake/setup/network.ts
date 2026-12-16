// Stands in for: GET    /api/v1/setup/routes                       (proposed) list routes with stops
// Stands in for: GET    /api/v1/setup/routes/{id}                  (proposed)
// Stands in for: POST   /api/v1/setup/routes                       (proposed) create route + stops
// Stands in for: PUT    /api/v1/setup/routes/{id}                  (proposed) replace name + stops
// Stands in for: PATCH  /api/v1/setup/routes/{id} {active}         (proposed)
// Stands in for: DELETE /api/v1/setup/routes/{id}                  (proposed; 409 IN_USE if a schedule uses it)
// Stands in for: GET    /api/v1/setup/stops                        (proposed) distinct stop names, for counter forms
// Stands in for: GET    /api/v1/setup/routes/{id}/fares?busType=   (proposed)
// Stands in for: PUT    /api/v1/setup/routes/{id}/fares/{busType}  (proposed) replace the whole fare matrix
import type { BusType, Poisha, Uuid } from '../../types'
import { SetupError, delay, invalid, load, newId, notFound, update } from './storage'
import type { SetupFare, SetupRoute, SetupRouteStop } from './types'

/** FAKE network setup: routes, stops (with travel minutes) and the fare matrix. Persisted in localStorage. */

export type RouteInput = Omit<SetupRoute, 'id'>

function validateRoute(r: RouteInput, others: SetupRoute[]): SetupRouteStop[] {
  if (!r.name.trim()) invalid('name', 'Route name is required', 'রুটের নাম দিন')
  if (others.some((o) => o.name.trim().toLowerCase() === r.name.trim().toLowerCase()))
    throw new SetupError('DUPLICATE', 'A route with this name exists', 'এই নামে রুট আগেই আছে', 'name')
  if (r.stops.length < 2) invalid('stops', 'A route needs at least 2 stops', 'রুটে অন্তত ২টি স্টপ লাগবে')
  const stops = r.stops.map((s, i) => ({ ...s, seq: i + 1, name: s.name.trim(), nameBn: s.nameBn.trim() }))
  const seen = new Set<string>()
  stops.forEach((s, i) => {
    if (!s.name || !s.nameBn) invalid(`stops.${i}.name`, `Stop ${i + 1}: name (Bangla and English) is required`, `স্টপ ${i + 1}: বাংলা ও ইংরেজি নাম দিন`)
    if (seen.has(s.name.toLowerCase())) invalid(`stops.${i}.name`, `Stop "${s.name}" appears twice`, `"${s.nameBn}" স্টপ দুবার আছে`)
    seen.add(s.name.toLowerCase())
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

/** Replaces name and stops. Fares for stops that no longer exist are dropped. */
export async function updateRoute(id: Uuid, input: RouteInput): Promise<SetupRoute> {
  const routes = load('routes')
  if (!routes.some((r) => r.id === id)) notFound('Route', 'রুট')
  const updated: SetupRoute = {
    ...input,
    id,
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

/** Distinct stops over all routes (English name + Bangla), for picking a counter's stop. */
export async function listStopNames(): Promise<{ name: string; nameBn: string }[]> {
  const m = new Map<string, string>()
  for (const r of load('routes')) for (const s of r.stops) if (!m.has(s.name)) m.set(s.name, s.nameBn)
  return delay([...m].map(([name, nameBn]) => ({ name, nameBn })))
}

// ---------- fares ----------

/** All fares of a route (optionally one coach type). Missing segment = no fare set (cannot be sold). */
export async function listFares(routeId: Uuid, busType?: BusType): Promise<SetupFare[]> {
  return delay(load('fares').filter((f) => f.routeId === routeId && (!busType || f.busType === busType)))
}

export interface FareCell {
  fromSeq: number
  toSeq: number
  /** null = clear this segment */
  amountPoisha: Poisha | null
}

/** Replaces the fare matrix of one route + coach type with the given cells (null amounts are removed). */
export async function saveFares(routeId: Uuid, busType: BusType, cells: FareCell[]): Promise<SetupFare[]> {
  const route = load('routes').find((r) => r.id === routeId)
  if (!route) notFound('Route', 'রুট')
  const n = route.stops.length
  const kept: SetupFare[] = []
  for (const c of cells) {
    if (c.amountPoisha === null) continue
    if (!(c.fromSeq >= 1 && c.fromSeq < c.toSeq && c.toSeq <= n))
      invalid(`${c.fromSeq}-${c.toSeq}`, `Segment ${c.fromSeq}-${c.toSeq} is not on this route`, `${c.fromSeq}-${c.toSeq} অংশটি এই রুটে নেই`)
    if (!Number.isInteger(c.amountPoisha) || c.amountPoisha < 0)
      invalid(`${c.fromSeq}-${c.toSeq}`, 'Fare must be 0 or more', 'ভাড়া ০ বা তার বেশি হতে হবে')
    kept.push({ routeId, busType, fromSeq: c.fromSeq, toSeq: c.toSeq, amountPoisha: c.amountPoisha })
  }
  update('fares', (all) => [...all.filter((f) => !(f.routeId === routeId && f.busType === busType)), ...kept])
  return delay(kept)
}
