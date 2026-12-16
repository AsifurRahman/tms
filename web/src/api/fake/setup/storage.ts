// Stands in for: the database behind the proposed /api/v1/setup/* endpoints (nothing here reaches the server).
import { ApiError } from '../../errors'
import type { Uuid } from '../../types'
import { SEED } from './seed'

/**
 * FAKE setup store persistence: browser localStorage, one key per entity, versioned.
 * Bump STORE_VERSION when a type or the seed changes shape; old keys are then ignored (and the seed reloads).
 */
export const STORE_VERSION = 2
const PREFIX = `tms.setup.v${STORE_VERSION}.`

export type SetupEntity = keyof typeof SEED
type EntityValue<K extends SetupEntity> = (typeof SEED)[K]

/** Simulated network latency of every store call. */
export const FAKE_LATENCY_MS = 150

export function delay<T>(value: T, ms = FAKE_LATENCY_MS): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms))
}

/** Deep copy so callers can never mutate stored state by accident. */
function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

export function load<K extends SetupEntity>(entity: K): EntityValue<K> {
  try {
    const raw = localStorage.getItem(PREFIX + entity)
    if (raw) return JSON.parse(raw) as EntityValue<K>
  } catch {
    // corrupted or unavailable storage: fall back to the seed
  }
  return clone(SEED[entity])
}

export function save<K extends SetupEntity>(entity: K, value: EntityValue<K>): void {
  localStorage.setItem(PREFIX + entity, JSON.stringify(value))
}

/** Read-modify-write one entity; returns the new value. */
export function update<K extends SetupEntity>(entity: K, fn: (v: EntityValue<K>) => EntityValue<K>): EntityValue<K> {
  const next = fn(load(entity))
  save(entity, next)
  return clone(next)
}

/** Throw away every setup change in this browser and go back to the demo seed. Stands in for: nothing (demo only). */
export async function resetSetupDemoData(): Promise<void> {
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i)
    if (k && k.startsWith('tms.setup.')) localStorage.removeItem(k)
  }
  await delay(undefined)
}

export function newId(): Uuid {
  return crypto.randomUUID()
}

/**
 * Error thrown by the fake store. Same `{code, message}` shape as the real API (it IS an ApiError, status 400/404/409),
 * plus a Bangla message and the offending field so forms can show it next to the input.
 * Codes: VALIDATION (400), NOT_FOUND (404), DUPLICATE (409), IN_USE (409).
 */
export class SetupError extends ApiError {
  readonly messageBn: string
  readonly field?: string

  constructor(code: 'VALIDATION' | 'NOT_FOUND' | 'DUPLICATE' | 'IN_USE', message: string, messageBn: string, field?: string) {
    super(code === 'VALIDATION' ? 400 : code === 'NOT_FOUND' ? 404 : 409, { code, message })
    this.name = 'SetupError'
    this.messageBn = messageBn
    this.field = field
  }
}

export function isSetupError(e: unknown): e is SetupError {
  return e instanceof SetupError
}

/** Shorthand: throw a VALIDATION error. */
export function invalid(field: string, message: string, messageBn: string): never {
  throw new SetupError('VALIDATION', message, messageBn, field)
}

export function notFound(what: string, whatBn: string): never {
  throw new SetupError('NOT_FOUND', `${what} not found`, `${whatBn} পাওয়া যায়নি`)
}

export const PHONE_RE = /^01[3-9]\d{8}$/
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/

/**
 * TanStack Query keys of the setup store. Every key starts with 'setup', so
 * `queryClient.invalidateQueries({ queryKey: setupQk.all })` refreshes everything after a change.
 */
export const setupQk = {
  all: ['setup'] as const,
  summary: () => ['setup', 'summary'] as const,
  operator: () => ['setup', 'operator'] as const,
  counters: () => ['setup', 'counters'] as const,
  users: () => ['setup', 'users'] as const,
  policy: () => ['setup', 'policy'] as const,
  routes: () => ['setup', 'routes'] as const,
  route: (id: Uuid) => ['setup', 'routes', id] as const,
  fares: (routeId: Uuid) => ['setup', 'fares', routeId] as const,
  stopNames: () => ['setup', 'stopNames'] as const,
  layouts: () => ['setup', 'layouts'] as const,
  layout: (id: Uuid) => ['setup', 'layouts', id] as const,
  buses: () => ['setup', 'buses'] as const,
  schedules: () => ['setup', 'schedules'] as const,
  schedulePreview: (from: string, days: number) => ['setup', 'schedulePreview', from, days] as const,
  stops: () => ['setup', 'stops'] as const,
  farePeriods: () => ['setup', 'farePeriods'] as const,
  crew: () => ['setup', 'crew'] as const,
  tripCrew: () => ['setup', 'tripCrew'] as const,
}
