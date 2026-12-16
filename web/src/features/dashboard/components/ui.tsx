import { useEffect, useRef, useState, type ReactNode } from 'react'

/** White rounded section card with a title row. */
export function Card({
  title,
  right,
  children,
  className = '',
}: {
  title?: ReactNode
  right?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70 sm:p-5 ${className}`}>
      {(title || right) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-800">{title}</h2>
          {right}
        </div>
      )}
      {children}
    </section>
  )
}

/**
 * Wraps a value and briefly glows when it changes (not on first render).
 * `value` is any comparable key of what is shown.
 */
export function Flash({ value, children, className = '' }: { value: unknown; children: ReactNode; className?: string }) {
  const prev = useRef(value)
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (prev.current === value) return
    prev.current = value
    setOn(true)
    const t = setTimeout(() => setOn(false), 1600)
    return () => clearTimeout(t)
  }, [value])
  return (
    <span
      className={`rounded-md transition-colors duration-700 ${on ? 'bg-amber-200/80 ring-4 ring-amber-200/80' : 'bg-transparent ring-0 ring-transparent'} ${className}`}
    >
      {children}
    </span>
  )
}

/** Horizontal bar; fraction 0..1. */
export function Bar({ fraction, color = 'bg-emerald-500', track = 'bg-slate-100', className = 'h-2.5' }: {
  fraction: number
  color?: string
  track?: string
  className?: string
}) {
  const pct = Math.max(0, Math.min(1, Number.isFinite(fraction) ? fraction : 0)) * 100
  return (
    <div className={`w-full overflow-hidden rounded-full ${track} ${className}`}>
      <div className={`h-full rounded-full ${color} transition-[width] duration-700 ease-out`} style={{ width: `${pct}%` }} />
    </div>
  )
}

/** Occupancy colour: low = slate, mid = emerald, high = deep emerald. */
export function occupancyColor(f: number): string {
  if (f >= 0.8) return 'bg-emerald-600'
  if (f >= 0.4) return 'bg-emerald-500'
  if (f > 0) return 'bg-emerald-400'
  return 'bg-slate-300'
}

/** Seconds since `since` (ms), re-rendering every second. */
export function useSecondsSince(since: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  return since ? Math.max(0, Math.floor((now - since) / 1000)) : 0
}
