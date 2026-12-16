import { useCallback, useEffect, useState } from 'react'
import type { Instant, Uuid } from '../../api/types'

/** A hold this browser made. The seat map says HELD_BY_ME but does not return the allocationId, so we keep it here. */
export interface LocalHold {
  allocationId: Uuid
  seatNo: string
  fromSeq: number
  toSeq: number
  expiresAt: Instant
  /** Date.now() when the hold was made: seat-map responses older than this must not drop it */
  createdAtMs: number
}

const key = (tripId: Uuid) => `selling.holds.${tripId}`

function load(tripId: Uuid): LocalHold[] {
  try {
    const raw = sessionStorage.getItem(key(tripId))
    const list = raw ? (JSON.parse(raw) as LocalHold[]) : []
    return list.filter((h) => new Date(h.expiresAt).getTime() > Date.now())
  } catch {
    return []
  }
}

/** Holds of one trip, persisted in sessionStorage so a page reload can still sell or release them. */
export function useHolds(tripId: Uuid) {
  const [holds, setHolds] = useState<LocalHold[]>(() => load(tripId))

  useEffect(() => {
    if (holds.length) sessionStorage.setItem(key(tripId), JSON.stringify(holds))
    else sessionStorage.removeItem(key(tripId))
  }, [tripId, holds])

  const add = useCallback((h: LocalHold) => setHolds((l) => [...l.filter((x) => x.seatNo !== h.seatNo), h]), [])
  const remove = useCallback((ids: Uuid[]) => setHolds((l) => l.filter((x) => !ids.includes(x.allocationId))), [])

  return { holds, add, remove }
}
