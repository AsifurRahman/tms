import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { useStrings } from '../../i18n/strings'
import { setupSharedStrings } from './strings'

/**
 * Form controls for setup screens: Bangla-first labels, one look everywhere.
 * Every field: label, optional hint, optional error (string shown in red; see useFieldError in errors.tsx).
 */

const inputClass =
  'mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 focus:border-emerald-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-500'

interface FieldBase {
  label: ReactNode
  hint?: ReactNode
  error?: string | null
  required?: boolean
  disabled?: boolean
  className?: string
}

/** Label + control + hint + error wrapper (use for custom controls). */
export function Field({ label, hint, error, required, className = '', children }: Omit<FieldBase, 'disabled'> & { children: ReactNode }) {
  return (
    <label className={`block ${className}`}>
      <span className="text-sm text-slate-700">
        {label}
        {required && <span className="ml-0.5 text-red-600">*</span>}
      </span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-700">{error}</span>}
    </label>
  )
}

export function TextField({
  value,
  onChange,
  placeholder,
  maxLength,
  type = 'text',
  ...f
}: FieldBase & {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  maxLength?: number
  type?: 'text' | 'tel' | 'password'
}) {
  return (
    <Field {...f}>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={f.disabled}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      />
    </Field>
  )
}

/** Multi-line text (addresses, ticket footer). */
export function TextAreaField({
  value,
  onChange,
  rows = 3,
  ...f
}: FieldBase & { value: string; onChange: (v: string) => void; rows?: number }) {
  return (
    <Field {...f}>
      <textarea value={value} rows={rows} disabled={f.disabled} onChange={(e) => onChange(e.target.value)} className={inputClass} />
    </Field>
  )
}

/** Number input; empty input gives null. `suffix` e.g. "মিনিট" or "৳". */
export function NumberField({
  value,
  onChange,
  min,
  max,
  step,
  suffix,
  ...f
}: FieldBase & {
  value: number | null
  onChange: (v: number | null) => void
  min?: number
  max?: number
  step?: number
  suffix?: ReactNode
}) {
  return (
    <Field {...f}>
      <span className="flex items-center gap-2">
        <input
          type="number"
          inputMode="decimal"
          value={value ?? ''}
          min={min}
          max={max}
          step={step}
          disabled={f.disabled}
          onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
          className={`${inputClass} tabular-nums`}
        />
        {suffix && <span className="mt-1 shrink-0 text-sm text-slate-500">{suffix}</span>}
      </span>
    </Field>
  )
}

export interface SelectOption<V extends string> {
  value: V
  label: string
  disabled?: boolean
}

/** Select; `placeholder` adds an empty first option (value ''). */
export function SelectField<V extends string>({
  value,
  onChange,
  options,
  placeholder,
  ...f
}: FieldBase & {
  value: V | ''
  onChange: (v: V) => void
  options: SelectOption<V>[]
  placeholder?: string | true
}) {
  const s = useStrings(setupSharedStrings)
  return (
    <Field {...f}>
      <select value={value} disabled={f.disabled} onChange={(e) => onChange(e.target.value as V)} className={inputClass}>
        {placeholder && <option value="">{placeholder === true ? s.choose : placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  )
}

/** On/off switch (e.g. active). */
export function ToggleField({
  value,
  onChange,
  label,
  hint,
  error,
  disabled,
  className = '',
}: Omit<FieldBase, 'required'> & { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className={className}>
      <label className="inline-flex cursor-pointer items-center gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={value}
          disabled={disabled}
          onClick={() => onChange(!value)}
          className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${value ? 'bg-emerald-600' : 'bg-slate-300'}`}
        >
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${value ? 'left-[22px]' : 'left-0.5'}`} />
        </button>
        <span className="text-sm text-slate-700">{label}</span>
      </label>
      {hint && !error && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
      {error && <span className="mt-1 block text-xs text-red-700">{error}</span>}
    </div>
  )
}

/** "HH:mm" 24h time (Asia/Dhaka wall clock). */
export function TimeField({ value, onChange, ...f }: FieldBase & { value: string; onChange: (v: string) => void }) {
  return (
    <Field {...f}>
      <input type="time" value={value} disabled={f.disabled} onChange={(e) => onChange(e.target.value)} className={`${inputClass} tabular-nums`} />
    </Field>
  )
}

/** Responsive grid for fields: <FormGrid cols={2}>...</FormGrid> */
export function FormGrid({ cols = 2, children }: { cols?: 1 | 2 | 3 | 4; children: ReactNode }) {
  const c = { 1: '', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' }[cols]
  return <div className={`grid gap-4 ${c}`}>{children}</div>
}

/** Buttons: primary (emerald), secondary (outline), danger (red), ghost (link-like). */
export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' | 'ghost'; size?: 'sm' | 'md' }) {
  const v = {
    primary: 'bg-emerald-700 text-white hover:bg-emerald-800 font-semibold',
    secondary: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50',
    danger: 'bg-red-600 text-white hover:bg-red-700 font-semibold',
    ghost: 'text-emerald-700 hover:bg-emerald-50',
  }[variant]
  const sz = size === 'sm' ? 'px-2 py-1 text-sm' : 'px-4 py-2'
  return <button type={type} className={`rounded ${sz} ${v} disabled:opacity-50 ${className}`} {...rest} />
}
