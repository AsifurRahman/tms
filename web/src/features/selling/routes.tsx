import type { RouteObject } from 'react-router'
import { paths } from '../../routes'
import { TripPage } from './pages/TripPage'
import { TripsPage } from './pages/TripsPage'

/** Routes owned by the selling feature (mounted under the counter layout by src/router.tsx). */
export const sellingRoutes: RouteObject[] = [
  { path: paths.counter, element: <TripsPage /> },
  { path: paths.trip, element: <TripPage /> },
]
