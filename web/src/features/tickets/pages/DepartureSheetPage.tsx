import { Placeholder } from '../../../components/Placeholder'
import { useStrings } from '../../../i18n/strings'
import { ticketsStrings } from '../strings'

/** /counter/trips/:tripId/departure-sheet : A4 departure sheet print view. */
export function DepartureSheetPage() {
  const s = useStrings(ticketsStrings)
  return <Placeholder title={s.sheetTitle} feature="tickets" />
}
