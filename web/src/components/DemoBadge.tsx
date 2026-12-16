import { common } from '../i18n/common'
import { useStrings } from '../i18n/strings'

/**
 * Small, unobtrusive marker for UI that shows faked data (anything coming from src/api/fake/).
 * Hidden on paper. Usage: <h2>SMS <DemoBadge /></h2>
 */
export function DemoBadge({ className = '' }: { className?: string }) {
  const s = useStrings(common)
  return (
    <span
      title={s.demoDataHint}
      className={`no-print ml-1 inline-flex items-center rounded border border-dashed border-amber-400 bg-amber-50 px-1.5 py-0 align-middle text-[10px] font-normal leading-4 text-amber-700 ${className}`}
    >
      {s.demoData}
    </span>
  )
}
