import { useI18n } from './I18nProvider'

/**
 * Typed per-language dictionaries, no i18n library.
 *
 * Pattern (each feature owns src/features/<name>/strings.ts):
 *
 *   export const strings = defineStrings({
 *     bn: { title: 'আজকের ট্রিপ', seatsLeft: (n: string) => `${n}টি আসন খালি` },
 *     en: { title: "Today's trips", seatsLeft: (n: string) => `${n} seats free` },
 *   })
 *   // in a component:
 *   const s = useStrings(strings)
 *   s.title; s.seatsLeft(f.num(5))
 *
 * `bn` is the source of truth; `en` must have exactly the same keys and value types (compile error otherwise).
 * Values are strings or functions returning strings (pass already-formatted numbers via useFormat()).
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type StringValue = string | ((...args: any[]) => string)
export type Dict = Record<string, StringValue>
export interface Strings<T extends Dict> {
  bn: T
  en: { [K in keyof T]: T[K] }
}

export function defineStrings<T extends Dict>(d: Strings<T>): Strings<T> {
  return d
}

export function useStrings<T extends Dict>(d: Strings<T>): T {
  const { lang } = useI18n()
  return d[lang] as T
}
