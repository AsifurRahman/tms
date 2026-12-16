import { useStrings } from '../../../i18n/strings'
import type { Grid } from '../lib/layoutGrid'
import { setupFleetStrings } from '../strings'

/**
 * Bus seat plan seen from above, front at the top (Bangladeshi coaches: door front-left, driver front-right).
 *  - mode 'view'   : read-only (size 'sm' for list thumbnails)
 *  - mode 'toggle' : click a cell to cycle seat -> aisle -> empty
 *  - mode 'labels' : seats become small inputs for their seat number
 */
export function SeatGrid({
  grid,
  mode = 'view',
  size = 'md',
  bad,
  onCellClick,
  onLabelChange,
}: {
  grid: Grid
  mode?: 'view' | 'toggle' | 'labels'
  size?: 'sm' | 'md'
  bad?: Set<string>
  onCellClick?: (r: number, c: number) => void
  onLabelChange?: (r: number, c: number, label: string) => void
}) {
  const s = useStrings(setupFleetStrings)
  const width = grid[0]?.length ?? 0
  const sm = size === 'sm'
  const cellW = sm ? 'w-2.5 rounded-[2px]' : 'w-11 rounded-md text-xs'
  const gap = sm ? 'gap-0.5' : 'gap-1.5'

  return (
    <div className={`inline-block border-2 border-slate-300 bg-slate-50 ${sm ? 'rounded p-1' : 'rounded-2xl p-3'}`}>
      {/* front of the bus */}
      {sm ? (
        <div className="mb-1 h-1 rounded-full bg-slate-300" />
      ) : (
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-dashed border-slate-300 pb-2 text-xs text-slate-500">
          <span className="flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1">
            <DoorIcon /> {s.door}
          </span>
          <span className="font-medium uppercase tracking-wide text-slate-400">{s.front}</span>
          <span className="flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1">
            <SteeringIcon /> {s.driver}
          </span>
        </div>
      )}
      <div className={`grid ${gap}`} style={{ gridTemplateColumns: `repeat(${width}, max-content)` }}>
        {grid.map((row, r) =>
          row.map((c, ci) => {
            const key = `${r}:${ci}`
            // a row with a sleeper berth is taller: berths are long
            const rowBerth = grid[r].some((x) => x.kind === 'seat' && x.berth)
            const cell = `${cellW} ${sm ? (rowBerth ? 'h-4' : 'h-2.5') : rowBerth ? 'h-24' : 'h-11'}`
            const isBad = bad?.has(key)
            if (sm) {
              return (
                <span
                  key={key}
                  className={`${cell} ${c.kind === 'seat' ? (c.berth ? 'bg-indigo-500' : 'bg-emerald-500') : c.kind === 'aisle' ? 'bg-transparent' : 'bg-slate-200'}`}
                />
              )
            }
            if (mode === 'labels' && c.kind === 'seat') {
              return (
                <input
                  key={key}
                  value={c.label}
                  maxLength={4}
                  aria-label={`${r + 1}-${ci + 1}`}
                  onChange={(e) => onLabelChange?.(r, ci, e.target.value.toUpperCase())}
                  className={`${cell} border-2 bg-white text-center font-semibold uppercase focus:outline-none ${isBad ? 'border-red-500 text-red-700' : c.berth ? 'border-indigo-500 text-indigo-800 focus:border-indigo-700' : 'border-emerald-500 text-emerald-800 focus:border-emerald-700'}`}
                />
              )
            }
            const look =
              c.kind === 'seat'
                ? `border-2 ${isBad ? 'border-red-500 bg-red-50 text-red-700' : c.berth ? 'border-indigo-600 bg-indigo-50 text-indigo-800' : 'border-emerald-600 bg-emerald-50 text-emerald-800'} font-semibold`
                : c.kind === 'aisle'
                  ? 'border border-transparent bg-transparent text-slate-300'
                  : 'border border-dashed border-slate-300 bg-slate-100 text-slate-300'
            const content = c.kind === 'seat' ? c.label || '?' : c.kind === 'aisle' ? '·' : ''
            if (mode === 'toggle') {
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onCellClick?.(r, ci)}
                  title={c.kind === 'seat' ? (c.berth ? s.legendBerth : s.legendSeat) : c.kind === 'aisle' ? s.legendAisle : s.legendEmpty}
                  className={`${cell} ${look} transition hover:ring-2 hover:ring-emerald-300`}
                >
                  {content}
                </button>
              )
            }
            return (
              <span key={key} className={`${cell} ${look} flex items-center justify-center`}>
                {content}
              </span>
            )
          }),
        )}
      </div>
      {!sm && <div className="mt-3 border-t border-dashed border-slate-300 pt-1 text-center text-xs uppercase tracking-wide text-slate-400">{s.back}</div>}
    </div>
  )
}

function DoorIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
      <path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18M14 12h.01" />
    </svg>
  )
}

function SteeringIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="2" />
      <path d="M3.5 10h6.5M14 10h6.5M12 14v7" />
    </svg>
  )
}

/** Legend for the designer. */
export function SeatLegend() {
  const s = useStrings(setupFleetStrings)
  return (
    <div className="flex flex-wrap gap-4 text-xs text-slate-600">
      <span className="flex items-center gap-1">
        <span className="inline-block h-4 w-4 rounded border-2 border-emerald-600 bg-emerald-50" /> {s.legendSeat}
      </span>
      <span className="flex items-center gap-1">
        <span className="inline-block h-6 w-3 rounded border-2 border-indigo-600 bg-indigo-50" /> {s.legendBerth}
      </span>
      <span className="flex items-center gap-1">
        <span className="inline-block h-4 w-4 rounded text-center leading-4 text-slate-400">·</span> {s.legendAisle}
      </span>
      <span className="flex items-center gap-1">
        <span className="inline-block h-4 w-4 rounded border border-dashed border-slate-300 bg-slate-100" /> {s.legendEmpty}
      </span>
    </div>
  )
}
