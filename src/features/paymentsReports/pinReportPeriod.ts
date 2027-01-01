import type { DashboardReportQuery, DashboardReportResponse } from '../../shared/api/dashboardApi'
import { isReportDate } from './reportAccessWindows'
import type { ReportPeriodSnapshot } from './types/ReportPeriodSnapshot'

export function pinReportPeriod(query: DashboardReportQuery, snapshot: ReportPeriodSnapshot): DashboardReportQuery {
  if (query.kind === 'product-sales' && query.productView === 'never-sold' && !snapshot.effectiveWindow) return query
  // Relative days use the existing explicit-date route. Year retains its monthly buckets.
  const period = query.period === 'quarter' || query.period === 'year' ? query.period : 'custom'
  return { ...query, period, from: snapshot.from, to: snapshot.to, dayStartHour: snapshot.dayStartHour,
    window: snapshot.effectiveWindow ?? undefined }
}

export function snapshotReportPeriod(query: DashboardReportQuery, response: DashboardReportResponse, pinned?: ReportPeriodSnapshot): ReportPeriodSnapshot {
  if (pinned?.effectiveWindow) return pinned
  const { from, to, dayStartHour, timeZone, effectiveWindow } = response
  const snapshot = { from, to, dayStartHour, timeZone, effectiveWindow }
  if (!effectiveWindow) return snapshot
  if (!isReportDate(from) || !isReportDate(to) || from > to) throw Error('Invalid report calendar')
  if (query.from && query.to) return { ...snapshot, from: query.from, to: query.to }
  // A restricted response's dates describe the slice, not the original calendar.
  if (query.period === 'year' || query.period === 'quarter') {
    const year = Number(from.slice(0, 4))
    const startMonth = query.period === 'year' ? 0 : Math.floor((Number(from.slice(5, 7)) - 1) / 3) * 3
    const endMonth = startMonth + (query.period === 'year' ? 12 : 3)
    const date = (month: number, day: number) => new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10)
    return { ...snapshot, from: date(startMonth, 1), to: date(endMonth, 0) }
  }
  const datetime = new Date(response.generatedAtUtc)
  const clock = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
  const parts = (date: Date) => Object.fromEntries(clock.formatToParts(date).map(part => [part.type, part.value]))
  let local = parts(datetime)
  if (Number(local.hour) < dayStartHour) local = parts(new Date(datetime.getTime() - 86_400_000))
  const last = `${local.year}-${local.month}-${local.day}`
  const span = query.period === 'month' ? 29 : query.period === 'week' ? 6 : 0
  const first = new Date(Date.parse(last + 'T00:00:00Z') - span * 86_400_000).toISOString().slice(0, 10)
  if (from < first || to > last) throw Error('Invalid report calendar')
  return { ...snapshot, from: first, to: last }
}
