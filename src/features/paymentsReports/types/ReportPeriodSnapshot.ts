import type { DashboardReportResponse } from '../../../shared/api/dashboardApi'

export type ReportPeriodSnapshot = Pick<DashboardReportResponse, 'from' | 'to' | 'timeZone' | 'dayStartHour' | 'effectiveWindow'>
