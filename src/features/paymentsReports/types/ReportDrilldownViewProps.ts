import type { DashboardView } from '../../../shared/api/dashboardApi'
import type { DashboardFinanceFilters } from '../../../shared/api/types/DashboardFinanceFilters'
import type { DashboardFormatters, DashboardTranslate } from '../../../pages/admin/dashboardFormatting'
import type { DashboardState } from '../../../pages/admin/useDashboardData'
import type { ReportDrilldownTarget } from './ReportDrilldownTarget'
import type { ReportPeriodSnapshot } from './ReportPeriodSnapshot'

export type ReportDrilldownViewProps = {
  state: DashboardState
  view: DashboardView
  userId: string | undefined
  target: ReportDrilldownTarget
  periodSnapshot: ReportPeriodSnapshot
  finance: DashboardFinanceFilters
  locale: string
  t: DashboardTranslate
  formatters: DashboardFormatters
  onInspect: (target: ReportDrilldownTarget) => void
}
