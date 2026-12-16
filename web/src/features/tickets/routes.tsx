import type { RouteObject } from 'react-router'
import { paths } from '../../routes'
import { DepartureSheetPage } from './pages/DepartureSheetPage'
import { FindTicketPage } from './pages/FindTicketPage'
import { TicketPrintPage } from './pages/TicketPrintPage'

/** Routes owned by the tickets feature (mounted under the counter layout by src/router.tsx). */
export const ticketsRoutes: RouteObject[] = [
  { path: paths.tickets, element: <FindTicketPage /> },
  { path: paths.ticketPrint, element: <TicketPrintPage /> },
  { path: paths.departureSheet, element: <DepartureSheetPage /> },
]
