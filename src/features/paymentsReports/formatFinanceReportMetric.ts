import type { DashboardReportResponse } from '../../shared/api/dashboardApi'
import type { DashboardFormatters } from '../../pages/admin/dashboardFormatting'

export function formatFinanceReportMetric(metric: DashboardReportResponse['metrics'][number], formatters: DashboardFormatters) {
  if (['knownCommissionAmount', 'commissionAdjustment', 'netCommissionAmount', 'accountOriginalCommission', 'accountNetCommission'].includes(metric.key)) {
    return formatters.commissionMoney.format(metric.value)
  }
  if (metric.unit === 'percent') return `${formatters.preciseNumber.format(metric.value)}%`
  return formatters.value(metric.value, metric.unit)
}
