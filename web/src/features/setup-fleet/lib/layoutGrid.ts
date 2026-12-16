import { generateSeats, type LayoutInput, type LayoutSeat, type SeatLayout } from '../../../api/fake/setup'

/**
 * Designer model of a seat layout: a grid of physical cells (the aisle is a real column here).
 *
 * The store's SeatLayout has seat-only columns plus `aisleAfterCol` (a gap drawn after that column). That cannot hold
 * a seat IN the aisle (the "last row of 5"), so on save:
 *  - if one inner column has no seat at all and is marked aisle, it is dropped and saved as aisleAfterCol (compact, like the seed);
 *  - otherwise the full physical grid is saved with aisleAfterCol = 0 and the aisle cells are simply cells without seats.
 * On load, aisleAfterCol > 0 re-inserts the aisle column; with 0 an inner column that is mostly empty is treated as the aisle.
 */

export type CellKind = 'seat' | 'aisle' | 'empty'
export interface DesignCell {
  kind: CellKind
  /** seat number; meaningful only when kind === 'seat' */
  label: string
  /** label typed by the user (kept on renumbering) */
  custom: boolean
}
export type Grid = DesignCell[][]

export type TemplateId = '2+2' | '2+1' | '1+1'
export const TEMPLATES: Record<TemplateId, { left: number; right: number }> = {
  '2+2': { left: 2, right: 2 },
  '2+1': { left: 2, right: 1 },
  '1+1': { left: 1, right: 1 },
}

export const MAX_ROWS = 26
export const MAX_COLS = 6
export const SEAT_NO_RE = /^[A-Z0-9]{1,4}$/

export function rowLetter(r: number): string {
  return String.fromCharCode(65 + r)
}

/** Auto seat numbers: row letter + running number of seats in that row (A1..A4, last row J1..J5). Custom labels stay. */
export function relabel(grid: Grid): Grid {
  return grid.map((row, r) => {
    let n = 0
    return row.map((c) => {
      if (c.kind !== 'seat') return { ...c, label: '', custom: false }
      n++
      return c.custom ? c : { ...c, label: `${rowLetter(r)}${n}` }
    })
  })
}

/** Grid from a template. Uses generateSeats for the seat block, then splits it around the aisle column. */
export function fromTemplate(t: TemplateId, rows: number, fullLastRow: boolean): Grid {
  const { left, right } = TEMPLATES[t]
  const width = left + 1 + right
  const grid: Grid = Array.from({ length: rows }, () =>
    Array.from({ length: width }, (_, c): DesignCell => ({ kind: c === left ? 'aisle' : 'empty', label: '', custom: false })),
  )
  for (const s of generateSeats(rows, left + right)) {
    const physical = s.col <= left ? s.col - 1 : s.col // skip the aisle column
    grid[s.row - 1][physical] = { kind: 'seat', label: s.seatNo, custom: false }
  }
  if (fullLastRow && rows > 0) grid[rows - 1][left] = { kind: 'seat', label: '', custom: false }
  return relabel(grid)
}

/** Index of the aisle column: an inner column where most cells are not seats (null if none). */
function detectAisle(grid: Grid): number | null {
  const width = grid[0]?.length ?? 0
  let best: number | null = null
  let bestEmpty = 0
  for (let c = 1; c < width - 1; c++) {
    const empty = grid.filter((row) => row[c].kind !== 'seat').length
    if (empty > grid.length / 2 && empty > bestEmpty) {
      best = c
      bestEmpty = empty
    }
  }
  return best
}

export function fromLayout(l: SeatLayout): Grid {
  const width = l.aisleAfterCol > 0 ? l.cols + 1 : l.cols
  const toPhysical = (col: number) => (l.aisleAfterCol > 0 && col > l.aisleAfterCol ? col : col - 1)
  const grid: Grid = Array.from({ length: l.rows }, () =>
    Array.from({ length: width }, (): DesignCell => ({ kind: 'empty', label: '', custom: false })),
  )
  for (const s of l.seats) {
    const r = s.row - 1
    const c = toPhysical(s.col)
    if (grid[r]?.[c]) grid[r][c] = { kind: 'seat', label: s.seatNo, custom: false }
  }
  const aisle = l.aisleAfterCol > 0 ? l.aisleAfterCol : detectAisle(grid)
  if (aisle !== null) for (const row of grid) if (row[aisle].kind !== 'seat') row[aisle] = { kind: 'aisle', label: '', custom: false }
  // mark labels that differ from the automatic numbering as custom, so renumbering keeps them
  const auto = relabel(grid.map((row) => row.map((c) => ({ ...c, custom: false }))))
  return grid.map((row, r) => row.map((c, ci) => (c.kind === 'seat' ? { ...c, custom: c.label !== auto[r][ci].label } : c)))
}

/** Grid -> store input (cols may exceed MAX_COLS when there is no droppable aisle column; the UI checks that). */
export function toLayoutInput(name: string, grid: Grid): LayoutInput {
  const rows = grid.length
  const width = grid[0]?.length ?? 0
  const seatCols = (c: number) => grid.some((row) => row[c].kind === 'seat')
  const aisleCol = (() => {
    for (let c = 1; c < width - 1; c++) if (!seatCols(c) && grid.some((row) => row[c].kind === 'aisle')) return c
    return null
  })()
  const seats: LayoutSeat[] = []
  grid.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (cell.kind !== 'seat') return
      const col = aisleCol !== null && c > aisleCol ? c : c + 1
      seats.push({ seatNo: cell.label.trim().toUpperCase(), row: r + 1, col })
    }),
  )
  if (aisleCol !== null) return { name, rows, cols: width - 1, aisleAfterCol: aisleCol, seats }
  return { name, rows, cols: width, aisleAfterCol: 0, seats }
}

export interface Pattern {
  left: number
  right: number
  /** seats in the last row when it differs from left + right (e.g. 5 on a 2+2) */
  lastRow: number | null
}

/** "2+2" style pattern of a grid, or null when there is no clear aisle. */
export function patternOf(grid: Grid): Pattern | null {
  const width = grid[0]?.length ?? 0
  let aisle: number | null = null
  for (let c = 1; c < width - 1; c++) {
    if (grid.filter((row) => row[c].kind === 'aisle').length >= Math.max(1, grid.length - 1)) {
      aisle = c
      break
    }
  }
  if (aisle === null) aisle = detectAisle(grid)
  if (aisle === null) return null
  const left = aisle
  const right = width - aisle - 1
  const last = grid[grid.length - 1]
  const lastSeats = last ? last.filter((c) => c.kind === 'seat').length : 0
  return { left, right, lastRow: lastSeats > left + right ? lastSeats : null }
}

export function seatCount(grid: Grid): number {
  return grid.reduce((n, row) => n + row.filter((c) => c.kind === 'seat').length, 0)
}

/** Seat numbers used more than once, and cells whose number is not valid. */
export function labelProblems(grid: Grid): { duplicates: string[]; bad: Set<string> } {
  const seen = new Map<string, number>()
  const bad = new Set<string>()
  grid.forEach((row, r) =>
    row.forEach((c, ci) => {
      if (c.kind !== 'seat') return
      const no = c.label.trim().toUpperCase()
      if (!SEAT_NO_RE.test(no)) bad.add(`${r}:${ci}`)
      seen.set(no, (seen.get(no) ?? 0) + 1)
    }),
  )
  const duplicates = [...seen].filter(([no, n]) => n > 1 && no).map(([no]) => no)
  grid.forEach((row, r) =>
    row.forEach((c, ci) => {
      if (c.kind === 'seat' && duplicates.includes(c.label.trim().toUpperCase())) bad.add(`${r}:${ci}`)
    }),
  )
  return { duplicates, bad }
}
