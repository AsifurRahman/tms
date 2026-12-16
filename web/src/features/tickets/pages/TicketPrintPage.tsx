import { Placeholder } from '../../../components/Placeholder'
import { useStrings } from '../../../i18n/strings'
import { ticketsStrings } from '../strings'

/** /counter/tickets/:ticketId/print?auto=1 : 80mm receipt print view. */
export function TicketPrintPage() {
  const s = useStrings(ticketsStrings)
  return <Placeholder title={s.printTitle} feature="tickets" />
}
