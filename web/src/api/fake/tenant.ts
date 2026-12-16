import type { Uuid } from '../types'

/**
 * Operator (tenant) display names. The login/refresh response has tenantId but no name.
 * Stands in for: GET /api/v1/me (proposed: user + role + counter + operator name), see design spec "who am I".
 * Values match backend demo/DemoSeeder.java.
 */
const OPERATORS: Record<Uuid, { name: string; nameBn: string }> = {
  '00000000-0000-0000-0000-00000000d001': { name: 'Demo Paribahan', nameBn: 'ডেমো পরিবহন' },
  '00000000-0000-0000-0000-00000000d002': { name: 'Test Paribahan', nameBn: 'টেস্ট পরিবহন' },
}

export function fakeOperatorName(tenantId: Uuid, lang: 'bn' | 'en'): string {
  const op = OPERATORS[tenantId]
  if (!op) return lang === 'bn' ? 'পরিবহন' : 'Operator'
  return lang === 'bn' ? op.nameBn : op.name
}

export interface FakeCounter {
  id: Uuid
  tenantId: Uuid
  name: string
  nameBn: string
  /** route stop name the counter sits at (DemoSeeder counter.stop_name) */
  stopName: string
}

/**
 * Counters of each operator (ids are deterministic in DemoSeeder: UUID.nameUUIDFromBytes(tenant + "/counter-...")).
 * Needed by the owner dashboard for GET /api/v1/cash/position?counterId= and to name counters in CashClosing (which has only counterId).
 * Stands in for: GET /api/v1/counters (proposed).
 */
export const FAKE_COUNTERS: FakeCounter[] = [
  {
    id: 'efdd5dd7-2ae6-3b3f-a717-1654f2eef55c',
    tenantId: '00000000-0000-0000-0000-00000000d001',
    name: 'Dhaka (Sayedabad)',
    nameBn: 'ঢাকা (সায়েদাবাদ)',
    stopName: 'Dhaka',
  },
  {
    id: '9573efe2-d335-31db-a70c-102ae8fad809',
    tenantId: '00000000-0000-0000-0000-00000000d001',
    name: 'Cumilla',
    nameBn: 'কুমিল্লা',
    stopName: 'Cumilla',
  },
  {
    id: '8f6d71e9-338d-31ef-b22a-4a19ec68e851',
    tenantId: '00000000-0000-0000-0000-00000000d002',
    name: 'Test Counter',
    nameBn: 'টেস্ট কাউন্টার',
    stopName: 'Gabtoli',
  },
]

/** Stands in for: GET /api/v1/counters (proposed). */
export function fakeCounters(tenantId: Uuid): FakeCounter[] {
  return FAKE_COUNTERS.filter((c) => c.tenantId === tenantId)
}

/** Counter by id (for the header and for naming closings). Stands in for: GET /api/v1/counters (proposed). */
export function fakeCounter(counterId: Uuid | null | undefined): FakeCounter | undefined {
  return counterId ? FAKE_COUNTERS.find((c) => c.id === counterId) : undefined
}
