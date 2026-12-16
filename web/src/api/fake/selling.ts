import type { BusType, Poisha } from '../types'

/**
 * Fares of the demo route (backend demo/DemoSeeder.java: Dhaka(1) - Cumilla(2) - Feni(3) - Chattogram(4), NON_AC only),
 * keyed "from-to" by route stop seq, in poisha. The backend computes the fare only when the ticket is sold
 * (FareService), so the counter cannot show it before selling.
 */
const DEMO_FARES: Record<string, Poisha> = {
  '1-2': 35000,
  '1-3': 45000,
  '1-4': 60000,
  '2-3': 20000,
  '2-4': 40000,
  '3-4': 25000,
}

/**
 * Fare for a segment, shown on the trip screen before the sale. null when unknown (no fare row = INVALID_SEGMENT on sale).
 * Stands in for: GET /api/v1/trips/{id}/fare?fromSeq=&toSeq= (proposed; or a `fares` list in GET /api/v1/trips/{id}).
 */
export function fakeSegmentFare(_busType: BusType, fromSeq: number, toSeq: number): Poisha | null {
  return DEMO_FARES[`${fromSeq}-${toSeq}`] ?? null
}
