import type { ReactNode } from 'react'
import { useStrings } from '../../i18n/strings'
import { setupSharedStrings } from './strings'

export interface Column<T> {
  /** unique per table */
  key: string
  header: ReactNode
  render: (row: T) => ReactNode
  align?: 'left' | 'right' | 'center'
  className?: string
}

/**
 * Simple table for setup lists.
 * Usage: <DataTable rows={buses} rowKey={(b) => b.id} columns={[{ key: 'reg', header: s.reg, render: (b) => b.registrationNo }]} />
 * `inactive(row)` greys a row out; `onRowClick` makes rows clickable.
 */
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  loading,
  empty,
  inactive,
  onRowClick,
}: {
  rows: T[] | undefined
  columns: Column<T>[]
  rowKey: (row: T) => string
  loading?: boolean
  empty?: ReactNode
  inactive?: (row: T) => boolean
  onRowClick?: (row: T) => void
}) {
  const s = useStrings(setupSharedStrings)
  const alignClass = (a?: Column<T>['align']) => (a === 'right' ? 'text-right' : a === 'center' ? 'text-center' : 'text-left')
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="min-w-full text-sm">
        <thead className="bg-slate-50 text-slate-600">
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={`px-3 py-2 font-medium ${alignClass(c.align)}`}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {loading && !rows && (
            <tr>
              <td colSpan={columns.length} className="px-3 py-6 text-center text-slate-400">
                ...
              </td>
            </tr>
          )}
          {rows && rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="px-3 py-6 text-center text-slate-500">
                {empty ?? s.empty}
              </td>
            </tr>
          )}
          {rows?.map((r) => (
            <tr
              key={rowKey(r)}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              className={`${inactive?.(r) ? 'text-slate-400' : ''} ${onRowClick ? 'cursor-pointer hover:bg-emerald-50' : ''}`}
            >
              {columns.map((c) => (
                <td key={c.key} className={`px-3 py-2 align-middle ${alignClass(c.align)} ${c.className ?? ''}`}>
                  {c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Green "active" / grey "inactive" pill. */
export function ActivePill({ active }: { active: boolean }) {
  const s = useStrings(setupSharedStrings)
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'}`}
    >
      {active ? s.active : s.inactive}
    </span>
  )
}
