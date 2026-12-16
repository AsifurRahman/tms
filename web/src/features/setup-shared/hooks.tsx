import { useMutation, useQueryClient } from '@tanstack/react-query'
import { isSetupError, setupQk } from '../../api/fake/setup'
import { useI18n } from '../../i18n/I18nProvider'
import { useErrorMessage } from '../../i18n/useFormat'

/**
 * useMutation for a fake setup store function; on success invalidates every setup query (setupQk.all).
 * Usage: const save = useSetupMutation((b: BusInput) => createBus(b)); save.mutate(input, { onSuccess: close })
 */
export function useSetupMutation<TVars, TResult>(fn: (vars: TVars) => Promise<TResult>) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: setupQk.all }),
  })
}

/** Localized message for any error: SetupError in the current language, otherwise the app's usual mapping. */
export function useSetupErrorMessage() {
  const { lang } = useI18n()
  const generic = useErrorMessage()
  return (e: unknown): string => (isSetupError(e) ? (lang === 'bn' ? e.messageBn : e.message) : generic(e))
}

/**
 * Message for one form field if `error` is a SetupError about it (exact field or "field.*"), else null.
 * Usage: const fe = useFieldError(save.error);  <TextField error={fe('registrationNo')} ... />
 */
export function useFieldError(error: unknown) {
  const msg = useSetupErrorMessage()
  return (field: string): string | null =>
    isSetupError(error) && error.field && (error.field === field || error.field.startsWith(`${field}.`)) ? msg(error) : null
}

/** Red error line for a whole form or action (renders nothing when error is falsy). */
export function SetupErrorText({ error, className = '' }: { error: unknown; className?: string }) {
  const msg = useSetupErrorMessage()
  if (!error) return null
  return <p className={`rounded bg-red-50 px-3 py-2 text-sm text-red-700 ${className}`}>{msg(error)}</p>
}
