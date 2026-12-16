import type { LayoutInfo, SeatState } from '../../../api/types'
import { useStrings } from '../../../i18n/strings'
import { useFormat } from '../../../i18n/useFormat'
import { sellingStrings } from '../strings'

export const seatStyle: Record<SeatState, string> = {
  FREE: 'border-emerald-500 bg-white text-emerald-900 hover:bg-emerald-50 cursor-pointer',
  HELD_BY_ME: 'border-amber-600 bg-amber-400 text-amber-950 font-bold ring-2 ring-amber-300 cursor-pointer',
  HELD: 'border-dashed border-orange-400 bg-orange-50 text-orange-700 cursor-not-allowed',
  SOLD: 'border-slate-500 bg-slate-500 text-white cursor-not-allowed',
}

function SeatIcon({ state }: { state: SeatState }) {
  if (state === 'SOLD') return <span aria-hidden>✕</span>
  if (state === 'HELD_BY_ME') return <span aria-hidden>✓</span>
  if (state === 'HELD') return <span aria-hidden>⏳</span>
  return null
}

/** 2+2 seat map with aisle, rows A-J top to bottom, front (driver) on top. */
export function SeatMapView({
  layout,
  states,
  onSeat,
  disabled,
}: {
  layout: LayoutInfo
  states: Record<string, SeatState>
  onSeat: (seatNo: string, state: SeatState) => void
  disabled?: boolean
}) {
  const s = useStrings(sellingStrings)
  const f = useFormat()
  const aisleAfter = Math.floor(layout.cols / 2)
  const byPos = new Map(layout.seats.map((x) => [`${x.row}:${x.col}`, x]))
  const rows = Array.from({ length: layout.rows }, (_, i) => i + 1)
  const cols = Array.from({ length: layout.cols }, (_, i) => i + 1)
  const gridCols = `1.5rem repeat(${aisleAfter}, 3.5rem) 1.75rem repeat(${layout.cols - aisleAfter}, 3.5rem)`

  return (
    <div className="inline-block rounded-2xl border-2 border-slate-300 bg-slate-50 p-3">
      {/* front of the bus */}
      <div className="mb-3 grid items-center gap-1.5" style={{ gridTemplateColumns: gridCols }}>
        <span />
        <span
          className="flex h-9 items-center justify-center rounded border border-slate-300 bg-white text-[11px] text-slate-500"
          style={{ gridColumn: `span ${aisleAfter}` }}
        >
          {s.door}
        </span>
        <span className="text-center text-[10px] text-slate-400">{s.front}</span>
        <span
          className="flex h-9 items-center justify-center gap-1 rounded border border-slate-400 bg-slate-200 text-xs font-medium text-slate-700"
          style={{ gridColumn: `span ${layout.cols - aisleAfter}` }}
        >
          <span aria-hidden>◎</span> {s.driver}
        </span>
      </div>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: gridCols }}>
        {rows.flatMap((r) => {
          const letter = layout.seats.find((x) => x.row === r)?.seatNo.replace(/\d+$/, '') ?? String(r)
          const cells = [
            <span key={`l${r}`} className="flex items-center justify-center text-xs font-semibold text-slate-400">
              {letter}
            </span>,
          ]
          for (const col of cols) {
            if (col === aisleAfter + 1) cells.push(<span key={`a${r}`} />)
            const seat = byPos.get(`${r}:${col}`)
            if (!seat) {
              cells.push(<span key={`${r}:${col}`} />)
              continue
            }
            const state = states[seat.seatNo] ?? 'FREE'
            const clickable = !disabled && (state === 'FREE' || state === 'HELD_BY_ME')
            cells.push(
              <button
                key={seat.seatNo}
                type="button"
                tabIndex={-1}
                disabled={!clickable}
                onClick={() => onSeat(seat.seatNo, state)}
                title={`${seat.seatNo} · ${stateLabel(state)}`}
                className={`flex h-11 flex-col items-center justify-center rounded-md border-2 text-sm leading-tight transition-colors disabled:opacity-100 ${seatStyle[state]} ${
                  disabled && state === 'FREE' ? '!cursor-not-allowed opacity-60' : ''
                }`}
              >
                <span>{f.digits(seat.seatNo)}</span>
                <span className="text-[10px] leading-none">
                  <SeatIcon state={state} />
                </span>
              </button>,
            )
          }
          return cells
        })}
      </div>
    </div>
  )

  function stateLabel(st: SeatState) {
    return { FREE: s.legendFree, HELD_BY_ME: s.legendHeldByMe, HELD: s.legendHeld, SOLD: s.legendSold }[st]
  }
}

export function SeatLegend({ counts }: { counts: Record<SeatState, number> }) {
  const s = useStrings(sellingStrings)
  const f = useFormat()
  const items: [SeatState, string][] = [
    ['FREE', s.legendFree],
    ['HELD_BY_ME', s.legendHeldByMe],
    ['HELD', s.legendHeld],
    ['SOLD', s.legendSold],
  ]
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-700">
      {items.map(([st, label]) => (
        <li key={st} className="flex items-center gap-1.5">
          <span className={`inline-flex h-5 w-6 items-center justify-center rounded border-2 text-[10px] ${seatStyle[st]}`}>
            <SeatIcon state={st} />
          </span>
          {label} <span className="text-slate-400">({f.num(counts[st])})</span>
        </li>
      ))}
    </ul>
  )
}
