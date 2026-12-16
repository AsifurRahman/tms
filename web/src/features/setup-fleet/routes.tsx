import type { RouteObject } from 'react-router'
import { paths } from '../../routes'
import { SetupBusesPage } from './pages/SetupBusesPage'
import { SetupLayoutsPage } from './pages/SetupLayoutsPage'
import { SetupSchedulePage } from './pages/SetupSchedulePage'

/** Routes owned by setup-fleet (mounted under the OWNER/MANAGER layout by src/router.tsx). */
export const setupFleetRoutes: RouteObject[] = [
  { path: paths.setupBuses, element: <SetupBusesPage /> },
  { path: paths.setupLayouts, element: <SetupLayoutsPage /> },
  { path: paths.setupSchedule, element: <SetupSchedulePage /> },
]
