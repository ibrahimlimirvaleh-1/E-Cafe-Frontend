import type { DashboardReportResponse } from '../../../shared/api/dashboardApi'
import type { DashboardTranslate, DashboardFormatters } from '../../../pages/admin/dashboardFormatting'

export type FinanceReportExtrasProps = {
  data: DashboardReportResponse
  locale: string
  t: DashboardTranslate
  formatters: DashboardFormatters
}
