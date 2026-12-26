import type { DashboardReportDrilldown } from '../../../shared/api/types/DashboardReportDrilldown'

export type ReportDrilldownTarget = DashboardReportDrilldown & {
  kind: 'sales' | 'account-sales' | 'sales-corrections'
  sourceOrderId?: number
  salesWaiterId?: number
}
