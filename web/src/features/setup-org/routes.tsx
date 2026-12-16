import type { RouteObject } from 'react-router'
import { paths } from '../../routes'
import { SetupCountersPage } from './pages/SetupCountersPage'
import { SetupOperatorPage } from './pages/SetupOperatorPage'
import { SetupPolicyPage } from './pages/SetupPolicyPage'
import { SetupStaffPage } from './pages/SetupStaffPage'

/** Routes owned by setup-org (mounted under the OWNER/MANAGER layout by src/router.tsx). */
export const setupOrgRoutes: RouteObject[] = [
  { path: paths.setupOperator, element: <SetupOperatorPage /> },
  { path: paths.setupCounters, element: <SetupCountersPage /> },
  { path: paths.setupStaff, element: <SetupStaffPage /> },
  { path: paths.setupPolicy, element: <SetupPolicyPage /> },
]
