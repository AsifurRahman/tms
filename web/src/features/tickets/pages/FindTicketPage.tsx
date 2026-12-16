import { Placeholder } from '../../../components/Placeholder'
import { useStrings } from '../../../i18n/strings'
import { ticketsStrings } from '../strings'

/** /counter/tickets?no= : find by number, reprint, cancel with refund quote. */
export function FindTicketPage() {
  const s = useStrings(ticketsStrings)
  return <Placeholder title={s.findTitle} feature="tickets" />
}
