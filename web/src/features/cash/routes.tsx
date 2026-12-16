import type { RouteObject } from 'react-router'
import { paths } from '../../routes'
import { CashPage } from './pages/CashPage'

/** Routes owned by the cash feature (mounted under the counter layout by src/router.tsx). */
export const cashRoutes: RouteObject[] = [{ path: paths.cash, element: <CashPage /> }]
