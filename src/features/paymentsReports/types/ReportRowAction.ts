import type { DashboardReportDetail } from '../../../shared/api/dashboardApi'

export type ReportRowAction = {
  label: string
  available: (row: DashboardReportDetail['rows'][number]) => boolean
  open: (row: DashboardReportDetail['rows'][number]) => void
}
