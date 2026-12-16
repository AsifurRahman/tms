import { useErrorMessage } from '../i18n/useFormat'

/** Localized error line for any thrown error (ApiError mapped by code). Renders nothing when error is falsy. */
export function ErrorText({ error, className = '' }: { error: unknown; className?: string }) {
  const msg = useErrorMessage()
  if (!error) return null
  return <p className={`rounded bg-red-50 px-3 py-2 text-sm text-red-700 ${className}`}>{msg(error)}</p>
}
