import type { RouteObject } from 'react-router'
import { paths } from '../../routes'
import { DashboardPage } from './pages/DashboardPage'

/** Routes owned by the dashboard feature (mounted under the owner layout by src/router.tsx). */
export const dashboardRoutes: RouteObject[] = [{ path: paths.dashboard, element: <DashboardPage /> }]
