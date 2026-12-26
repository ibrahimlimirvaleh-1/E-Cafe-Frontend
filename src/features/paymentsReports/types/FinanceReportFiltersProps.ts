import type { DashboardFinanceFilterOptions } from '../../../shared/api/types/DashboardFinanceFilterOptions'
import type { DashboardFinanceFilters } from '../../../shared/api/types/DashboardFinanceFilters'
import type { DashboardTranslate } from '../../../pages/admin/dashboardFormatting'

export type FinanceReportFiltersProps = {
  value: DashboardFinanceFilters
  options: DashboardFinanceFilterOptions | null | undefined
  onChange: (value: DashboardFinanceFilters) => void
  t: DashboardTranslate
  waiterOnly?: boolean
}
