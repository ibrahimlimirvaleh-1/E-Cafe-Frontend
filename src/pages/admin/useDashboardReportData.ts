import { useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, normalizeCaughtApiError } from '../../shared/api/httpClient'
import { exportDashboardReport, getDashboardReport, type DashboardPaymentEvent, type DashboardReportKind, type DashboardReportQuery, type DashboardReportResponse, type DashboardView } from '../../shared/api/dashboardApi'
import type { DashboardTranslate } from './dashboardFormatting'
import type { DashboardState } from './useDashboardData'
import type { DashboardFinanceFilters } from '../../shared/api/types/DashboardFinanceFilters'
import { financeReportKinds, financeOnlyReportKinds, realOnlyFilteredReportKinds, reportFinanceFilterMode } from '../../features/paymentsReports/reportKinds'
import type { ReportDrilldownTarget } from '../../features/paymentsReports/types/ReportDrilldownTarget'
import { pinReportPeriod, snapshotReportPeriod } from '../../features/paymentsReports/pinReportPeriod'
import type { ReportPeriodSnapshot } from '../../features/paymentsReports/types/ReportPeriodSnapshot'
import { parseReportAccess } from '../../features/paymentsReports/reportAccessWindows'
import type { ReportAccessOptions } from '../../features/paymentsReports/types/ReportAccessOptions'
import type { DashboardReportWindow } from '../../shared/api/types/DashboardReportWindow'

type ScopedResult = { key: string; data: DashboardReportResponse; period: ReportPeriodSnapshot }

function reportAccessFailure(caught: unknown, query: DashboardReportQuery, t: DashboardTranslate, snapshot?: ReportPeriodSnapshot) {
  if (!(caught instanceof ApiError) || query.view !== 'owner') return null
  const code = String(caught.code)
  if (caught.statusCode === 400 && query.restaurantId && ['PackageReportPeriodsSeparated', '5214'].includes(code)) {
    const access = parseReportAccess(caught.reportAccess)
    if (access && (query.dayStartHour === undefined || query.dayStartHour === access.dayStartHour)
        && (!query.from || query.from <= access.from) && (!query.to || query.to >= access.to)
        && (!snapshot || access.timeZone === snapshot.timeZone && access.dayStartHour === snapshot.dayStartHour)) {
      // Older 5214 responses described the rejected slice rather than the report calendar.
      return { message: '', access: {
        from: snapshot?.from ?? query.from ?? access.from,
        to: snapshot?.to ?? query.to ?? access.to,
        timeZone: snapshot?.timeZone ?? access.timeZone,
        dayStartHour: snapshot?.dayStartHour ?? access.dayStartHour,
        windows: access.windows,
      } }
    }
  }
  if (caught.statusCode === 403 && ['PackageModuleUnavailable', '5213'].includes(code)) {
    return { message: t('reportAccess.unavailable') }
  }
  return null
}

export function useDashboardReportData(state: DashboardState, view: DashboardView, userId: string | undefined,
  kind: DashboardReportKind, statusId: number | null, paymentEvent: DashboardPaymentEvent, dayStartHour: number | undefined, reloadKey: number, t: DashboardTranslate, finance: DashboardFinanceFilters = {}, productView: 'sales' | 'never-sold' = 'sales', drilldown?: ReportDrilldownTarget, periodSnapshot?: ReportPeriodSnapshot) {
  const [cursor, setCursor] = useState<{ scope: string; pageIndex: number; period?: ReportPeriodSnapshot } | null>(null)
  const [result, setResult] = useState<ScopedResult | null>(null)
  const [failure, setFailure] = useState<{ key: string; message: string; access?: ReportAccessOptions } | null>(null)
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
  const baseQuery = useMemo<DashboardReportQuery>(() => {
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
      pageIndex: 1,
    }
    return request
  }, [view, kind, period, from, to, scopedRestaurantId, paymentMode, statusId, paymentEvent, dayStartHour, paymentMethodId, salesWaiterId, paymentRecorderId, productView, drilldown])
  const scopeKey = JSON.stringify([state.identityKey, userId, baseQuery, periodSnapshot])
  const currentCursor = cursor?.scope === scopeKey ? cursor : null
  const pageIndex = currentCursor?.pageIndex ?? 1
  const pinned = currentCursor?.period ?? periodSnapshot
  const query = useMemo(() => {
    const request = { ...baseQuery, pageIndex }
    return pinned ? pinReportPeriod(request, pinned) : request
  }, [baseQuery, pageIndex, pinned])
  const key = JSON.stringify([scopeKey, query])
  const canLoad = state.scopeReady && !state.reportMetadataBlocked && (state.canLoad || neverSold) && (!isFinance || view !== 'platform' || Boolean(scopedRestaurantId)) && (view !== 'manager' || !financeOnlyReportKinds.includes(kind))
  const currentFailure = canLoad && failure?.key === key ? failure : null
  const currentResult = canLoad && !currentFailure && result?.key === key ? result : null
  const data = currentResult?.data ?? null

  useEffect(() => { setCursor(current => current?.scope === scopeKey ? current : null) }, [scopeKey])

  useEffect(() => {
    if (state.reportMetadataBlocked) {
      setResult(null)
      setLoading(false)
    }
    if (!canLoad) return
    const controller = new AbortController()
    setLoading(true)
    setFailure(null)
    void getDashboardReport(query, controller.signal).then((response) => {
      if (controller.signal.aborted) return
      if (response.kind !== kind || query.dayStartHour !== undefined && response.dayStartHour !== query.dayStartHour || !Number.isInteger(response.dayStartHour) || response.dayStartHour < 0 || response.dayStartHour > 12 || (['payments', 'settlements', 'branches'].includes(kind) || realOnlyFilteredReportKinds.includes(kind)) && response.paymentMode !== query.paymentMode) {
        throw new Error(t('dashboardReports.responseMismatch'))
      }
      if (pinned) {
        const datesMatch = pinned.effectiveWindow
          ? response.from >= pinned.from && response.to <= pinned.to && response.from <= response.to
          : response.from === pinned.from && response.to === pinned.to
        if (!datesMatch || response.timeZone !== pinned.timeZone) throw new Error(t('dashboardReports.responseMismatch'))
      }
      setResult({ key, data: response, period: snapshotReportPeriod(query, response, pinned) })
    }).catch((caught) => {
      if (controller.signal.aborted) return
      setResult(previous => previous?.key === key ? null : previous)
      const accessFailure = reportAccessFailure(caught, query, t, pinned)
      setFailure({ key, ...(accessFailure ?? { message: normalizeCaughtApiError(caught, t('dashboardReports.loadError')).message }) })
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false)
    })
    return () => controller.abort()
  }, [canLoad, key, kind, query, reloadKey, t, pinned, state.reportMetadataBlocked])

  useEffect(() => {
    exportAbort.current?.abort()
    exportAbort.current = null
    setExporting(false)
    setExportError('')
    return () => { exportAbort.current?.abort() }
  }, [key, reloadKey, state.reportMetadataBlocked])

  async function download() {
    if (!currentResult || !data || !canLoad || exporting) return
    const controller = new AbortController()
    exportAbort.current = controller
    setExporting(true)
    setExportError('')
    const { period: snapshot } = currentResult
    const exportQuery = pinReportPeriod(query, snapshot)
    try {
      const blob = await exportDashboardReport(exportQuery, controller.signal)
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
      if (controller.signal.aborted) return
      const accessFailure = reportAccessFailure(caught, exportQuery, t, snapshot)
      if (accessFailure) {
        setResult(previous => previous?.key === key ? null : previous)
        setFailure({ key, ...accessFailure })
      } else setExportError(caught instanceof ApiError && caught.code === 'DashboardExportLimitExceeded'
        ? t('dashboardReports.exportLimit') : normalizeCaughtApiError(caught, t('dashboardReports.exportError')).message)
    } finally {
      if (exportAbort.current === controller) {
        exportAbort.current = null
        setExporting(false)
      }
    }
  }

  function setPageIndex(next: number) {
    if (!currentResult) return
    setCursor({ scope: scopeKey, pageIndex: next, period: currentResult.period.effectiveWindow ? currentResult.period : pinned })
  }

  function selectWindow(window: DashboardReportWindow) {
    const access = currentFailure?.access
    if (!access?.windows.includes(window)) return
    const { from, to, timeZone, dayStartHour } = access
    setCursor({ scope: scopeKey, pageIndex: 1, period: { from, to, timeZone, dayStartHour, effectiveWindow: window } })
  }

  function resetWindow() {
    setResult(null)
    setCursor(null)
  }

  return { data, error: currentFailure?.message ?? '', access: currentFailure?.access, selectWindow,
    resetWindow: !periodSnapshot && currentCursor?.period?.effectiveWindow ? resetWindow : undefined,
    period: currentResult?.period, loading, exporting, exportError, pageIndex, setPageIndex, download, canLoad, query }
}
