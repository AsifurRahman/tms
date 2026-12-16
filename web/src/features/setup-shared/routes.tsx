import type { RouteObject } from 'react-router'
import { paths } from '../../routes'
import { SetupOverviewPage } from './pages/SetupOverviewPage'

/** /setup overview (mounted under the OWNER/MANAGER layout by src/router.tsx). */
export const setupSharedRoutes: RouteObject[] = [{ path: paths.setup, element: <SetupOverviewPage /> }]
