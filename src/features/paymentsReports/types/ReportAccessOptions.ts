import type { DashboardReportWindow } from '../../../shared/api/types/DashboardReportWindow'
import type { ReportPeriodSnapshot } from './ReportPeriodSnapshot'

export type ReportAccessOptions = Omit<ReportPeriodSnapshot, 'effectiveWindow'> & { windows: DashboardReportWindow[] }
