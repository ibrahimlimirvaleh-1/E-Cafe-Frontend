import { Download, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useDashboardReportData } from '../../pages/admin/useDashboardReportData'
import { OperationalReportTable } from '../../pages/admin/OperationalReportTable'
import { PaginationControls } from '../../shared/ui/PaginationControls'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { reportDrilldown } from './reportDrilldown'
import { formatFinanceReportMetric } from './formatFinanceReportMetric'
import { useAuth } from '../../shared/auth/AuthContext'
import { canAccessRestaurant, hasPermission } from '../../shared/auth/authz'
import type { ReportDrilldownViewProps } from './types/ReportDrilldownViewProps'
import { ReportAccessPanel } from './ReportAccessPanel'

export function ReportDrilldownView({ state, view, userId, target, periodSnapshot, finance, locale, t, formatters, onInspect }: ReportDrilldownViewProps) {
  const [reload, setReload] = useState(0)
  const auth = useAuth()
  const report = useDashboardReportData(state, view, userId, target.kind, null, 'all', periodSnapshot.dayStartHour, reload, t, finance, 'sales', target, periodSnapshot)
  const data = report.data, pages = data ? Math.max(1, Math.ceil(data.totalRows / data.pageSize)) : 1
  const corrections = target.kind === 'sales-corrections'
  const unfilteredAccount = corrections && target.tableSessionId && !report.query.orderId &&
    !report.query.salesWaiterId && !report.query.paymentMethodId && !report.query.paymentRecorderId
  const accountMetrics = unfilteredAccount ? data?.metrics.filter(metric => metric.key.startsWith('account')) ?? [] : []
  const metrics = corrections ? data?.metrics.filter(metric => !metric.key.startsWith('account')) : data?.metrics
  const sourceOrderLink = target.sourceOrderId && target.dataRestaurantId && auth.isProfileVerified &&
    hasPermission(auth.user, 'ViewReports') && canAccessRestaurant(auth.user, String(target.dataRestaurantId))
    ? `/admin/orders/${target.sourceOrderId}?restaurantId=${target.dataRestaurantId}` : null
  const rowAction = data?.detail && (target.kind === 'account-sales' || corrections && !target.tableSessionId) ? {
    label: t(corrections ? 'reports160.originalAccount' : 'reports160.details'),
    available: (row: NonNullable<typeof data.detail>['rows'][number]) => Boolean(reportDrilldown(data.kind, data.detail!, row)),
    open: (row: NonNullable<typeof data.detail>['rows'][number]) => {
      const next = reportDrilldown(data.kind, data.detail!, row)
      if (next) onInspect(corrections ? next : { ...target, ...next })
    },
  } : undefined
  return <div className="report-drilldown-view">
    <div className="report-drilldown-actions"><button type="button" className="payments-v2-secondary" onClick={() => setReload(value => value + 1)} aria-label={t('dashboard.refresh')}><RefreshCw size={17} aria-hidden="true" /></button><button type="button" className="payments-v2-secondary" disabled={!data || report.exporting} onClick={() => void report.download()}><Download size={17} aria-hidden="true" />{t('dashboardReports.export')}</button></div>
    {report.loading ? <p role="status">{t('dashboardReports.loading')}</p> : null}
    {report.error || report.exportError ? <StatusMessage tone="danger" autoHideMs={false}>{report.error || report.exportError}</StatusMessage> : null}
    <ReportAccessPanel access={report.access} window={report.period?.effectiveWindow} onSelect={report.selectWindow} t={t} />
    {data ? <>
      {sourceOrderLink ? <p><Link to={sourceOrderLink} target="_blank" rel="noopener">{t('reports160.originalOrder')} #{target.sourceOrderId}</Link></p> : null}
      {accountMetrics.length ? <section aria-label={t('reports160.allTimeAccountTotals')}><h3>{t('reports160.allTimeAccountTotals')}</h3>
        <dl className="report-detail-metrics">{accountMetrics.map(metric => <div key={metric.key}><dt>{t(`paymentsReports.metric.${metric.key}`)}</dt><dd>{formatFinanceReportMetric(metric, formatters)}</dd></div>)}</dl>
      </section> : null}
      {corrections && target.tableSessionId ? <h3>{t('paymentsReports.sales-corrections')}</h3> : null}
      <dl className="report-detail-metrics">{metrics?.map(metric => <div key={metric.key}><dt>{t(`paymentsReports.metric.${metric.key}`, { defaultValue: metric.key })}</dt><dd>{formatFinanceReportMetric(metric, formatters)}</dd></div>)}</dl>
      {data.detail?.rows.length ? <OperationalReportTable finance detail={data.detail} locale={locale} timeZone={data.timeZone} t={t} formatters={formatters} actors={data.filterOptions} rowAction={rowAction} /> : <p>{t('dashboardReports.empty')}</p>}
      <PaginationControls ariaLabel={t('dashboardReports.pages')} pageIndex={data.pageIndex} totalPages={pages} totalCount={data.totalRows} pageSize={data.pageSize} hasPreviousPage={data.pageIndex > 1} hasNextPage={data.pageIndex < pages} onPageChange={report.setPageIndex} />
    </> : null}
  </div>
}
