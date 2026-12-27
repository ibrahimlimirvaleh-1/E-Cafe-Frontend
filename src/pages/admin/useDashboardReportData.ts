import { useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, normalizeCaughtApiError } from '../../shared/api/httpClient'
import { exportDashboardReport, getDashboardReport, type DashboardPaymentEvent, type DashboardReportKind, type DashboardReportQuery, type DashboardReportResponse, type DashboardView } from '../../shared/api/dashboardApi'
import type { DashboardTranslate } from './dashboardFormatting'
import type { DashboardState } from './useDashboardData'
import type { DashboardFinanceFilters } from '../../shared/api/types/DashboardFinanceFilters'
import { financeReportKinds, financeOnlyReportKinds, realOnlyFilteredReportKinds, reportFinanceFilterMode } from '../../features/paymentsReports/reportKinds'
import type { ReportDrilldownTarget } from '../../features/paymentsReports/types/ReportDrilldownTarget'
import { pinReportPeriod } from '../../features/paymentsReports/pinReportPeriod'
import type { ReportPeriodSnapshot } from '../../features/paymentsReports/types/ReportPeriodSnapshot'

type ScopedResult = { key: string; data: DashboardReportResponse }

export function useDashboardReportData(state: DashboardState, view: DashboardView, userId: string | undefined,
  kind: DashboardReportKind, statusId: number | null, paymentEvent: DashboardPaymentEvent, dayStartHour: number | undefined, reloadKey: number, t: DashboardTranslate, finance: DashboardFinanceFilters = {}, productView: 'sales' | 'never-sold' = 'sales', drilldown?: ReportDrilldownTarget, periodSnapshot?: ReportPeriodSnapshot) {
  const [pageIndex, setPageIndex] = useState(1)
  const [result, setResult] = useState<ScopedResult | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const exportAbort = useRef<AbortController | null>(null)
  const { period: selectedPeriod, from, to, paymentMode, restaurantId } = state.filters
  const neverSold = kind === 'product-sales' && productView === 'never-sold'
  const period = neverSold ? 'today' : selectedPeriod
  const scopedRestaurantId = restaurantId ?? undefined
  const { paymentMethodId, salesWaiterId, paymentRecorderId } = finance
  const isFinance = financeReportKinds.includes(kind)
  const query = useMemo<DashboardReportQuery>(() => {
    const filterMode = reportFinanceFilterMode(kind)
    const request: DashboardReportQuery = {
      view, kind, period, restaurantId: scopedRestaurantId,
      ...(period === 'custom' ? { from, to } : {}),
      paymentMode: ['payments', 'settlements', 'branches'].includes(kind) ? paymentMode : 'real',
      statusId: kind === 'orders' || kind === 'reservations' ? statusId ?? undefined : undefined,
      paymentEvent: kind === 'payments' ? paymentEvent : undefined,
      dayStartHour,
      productView: kind === 'product-sales' ? productView : undefined,
      ...(filterMode !== 'none' ? { salesWaiterId: drilldown?.salesWaiterId ?? salesWaiterId } : {}),
      ...(filterMode === 'receipts' ? { paymentMethodId, paymentRecorderId } : {}),
      ...(drilldown ? { dataRestaurantId: drilldown.dataRestaurantId, tableSessionId: drilldown.tableSessionId, orderId: drilldown.orderId, itemId: drilldown.itemId } : {}),
      pageIndex,
    }
    return periodSnapshot ? pinReportPeriod(request, periodSnapshot) : request
  }, [view, kind, period, from, to, scopedRestaurantId, paymentMode, statusId, paymentEvent, dayStartHour, pageIndex, paymentMethodId, salesWaiterId, paymentRecorderId, productView, drilldown, periodSnapshot])
  const key = JSON.stringify([state.identityKey, userId, query])
  const filterKey = JSON.stringify([state.identityKey, userId, view, kind, period, from, to, scopedRestaurantId, query.paymentMode, statusId, paymentEvent, dayStartHour, paymentMethodId, salesWaiterId, paymentRecorderId, productView, drilldown])
  const canLoad = state.scopeReady && !state.reportMetadataBlocked && (state.canLoad || neverSold) && (!isFinance || view !== 'platform' || Boolean(scopedRestaurantId)) && (view !== 'manager' || !financeOnlyReportKinds.includes(kind))
  const data = canLoad && !error && result?.key === key ? result.data : null

  useEffect(() => { setPageIndex(1) }, [filterKey])

  useEffect(() => {
    if (state.reportMetadataBlocked) {
      setResult(null)
      setLoading(false)
    }
    if (!canLoad) return
    const controller = new AbortController()
    setLoading(true)
    setError('')
    void getDashboardReport(query, controller.signal).then((response) => {
      if (controller.signal.aborted) return
      if (response.kind !== kind || dayStartHour !== undefined && response.dayStartHour !== dayStartHour || !Number.isInteger(response.dayStartHour) || response.dayStartHour < 0 || response.dayStartHour > 12 || (['payments', 'settlements', 'branches'].includes(kind) || realOnlyFilteredReportKinds.includes(kind)) && response.paymentMode !== query.paymentMode) {
        throw new Error(t('dashboardReports.responseMismatch'))
      }
      if (periodSnapshot && (response.from !== periodSnapshot.from || response.to !== periodSnapshot.to || response.timeZone !== periodSnapshot.timeZone)) {
        throw new Error(t('dashboardReports.responseMismatch'))
      }
      setResult({ key, data: response })
    }).catch((caught) => {
      if (!controller.signal.aborted) setError(normalizeCaughtApiError(caught, t('dashboardReports.loadError')).message)
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [canLoad, key, kind, query, reloadKey, t, dayStartHour, periodSnapshot, state.reportMetadataBlocked])

  useEffect(() => {
    exportAbort.current?.abort()
    exportAbort.current = null
    setExporting(false)
    setExportError('')
    return () => { exportAbort.current?.abort() }
  }, [key, state.reportMetadataBlocked])

  async function download() {
    if (!data || !canLoad || exporting) return
    const controller = new AbortController()
    exportAbort.current = controller
    setExporting(true)
    setExportError('')
    try {
      const blob = await exportDashboardReport(pinReportPeriod(query, data), controller.signal)
      if (controller.signal.aborted) return
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `ecafe-${kind}-${data.from}-${data.to}-h${String(data.dayStartHour).padStart(2, '0')}${['payments', 'settlements', 'branches'].includes(kind) ? `-${query.paymentMode}` : ''}.csv`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (caught) {
      if (!controller.signal.aborted) setExportError(caught instanceof ApiError && caught.code === 'DashboardExportLimitExceeded'
        ? t('dashboardReports.exportLimit') : normalizeCaughtApiError(caught, t('dashboardReports.exportError')).message)
    } finally {
      if (exportAbort.current === controller) {
        exportAbort.current = null
        setExporting(false)
      }
    }
  }

  return { data, error, loading, exporting, exportError, pageIndex, setPageIndex, download, canLoad, query }
}
