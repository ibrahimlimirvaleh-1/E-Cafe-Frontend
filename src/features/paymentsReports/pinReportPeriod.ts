import type { DashboardReportQuery } from '../../shared/api/dashboardApi'
import type { ReportPeriodSnapshot } from './types/ReportPeriodSnapshot'

export function pinReportPeriod(query: DashboardReportQuery, snapshot: ReportPeriodSnapshot): DashboardReportQuery {
  if (query.kind === 'product-sales' && query.productView === 'never-sold') return query
  // Relative days use the existing explicit-date route. Year retains its monthly buckets.
  const period = query.period === 'quarter' || query.period === 'year' ? query.period : 'custom'
  return { ...query, period, from: snapshot.from, to: snapshot.to, dayStartHour: snapshot.dayStartHour }
}
