import type { RouteObject } from 'react-router'
import { paths } from '../../routes'
import { SetupFaresPage } from './pages/SetupFaresPage'
import { SetupRoutesPage } from './pages/SetupRoutesPage'

/** Routes owned by setup-network (mounted under the OWNER/MANAGER layout by src/router.tsx). */
export const setupNetworkRoutes: RouteObject[] = [
  { path: paths.setupRoutes, element: <SetupRoutesPage /> },
  { path: paths.setupFares, element: <SetupFaresPage /> },
]
