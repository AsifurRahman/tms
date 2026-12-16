/** Inject page CSS while a print view is mounted (each print view sets its own @page). */
export function PrintStyle({ css }: { css: string }) {
  return <style>{css}</style>
}
