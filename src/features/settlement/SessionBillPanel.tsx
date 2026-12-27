import { i18n } from '../../shared/i18n/i18n'
import { RefreshCw, ShieldCheck } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ecafeApi, type SessionBillResponse } from '../../shared/api/ecafeApi'
import { normalizeCaughtApiError } from '../../shared/api/httpClient'
import { useAuth } from '../../shared/auth/AuthContext'
import { paymentStatusLabel } from '../../shared/lib/paymentStatus'
import { Button } from '../../shared/ui/Button'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { useOrderInvalidation } from '../../shared/realtime/useOrderInvalidation'
import { ManualPaymentPanel } from '../paymentsReports/ManualPaymentPanel'
import type { SessionBillPanelProps } from './types/SessionBillPanelProps'
import './session-bill.css'


function money(amount: number, currency: string) {
  return `${amount.toFixed(2)} ${currency}`
}

export function SessionBillPanel({ restaurantId, sessionId, revision = 0, onBillChange, onLoadingChange, onPaymentCheckRequiredChange, blockNewPayments = false, timeZone }: SessionBillPanelProps) {
  const { user } = useAuth()
  const scope = `${user?.userId || ''}:${restaurantId}:${sessionId}`
  const scopeRef = useRef(scope)
  scopeRef.current = scope
  const onBillChangeRef = useRef(onBillChange)
  onBillChangeRef.current = onBillChange
  const onLoadingChangeRef = useRef(onLoadingChange)
  onLoadingChangeRef.current = onLoadingChange
  const requestIdRef = useRef(0)
  const paymentCheckIdRef = useRef(0)
  const previousRevisionRef = useRef(revision)
  const [manualContextRevision, setManualContextRevision] = useState(0)
  const [bill, setBill] = useState<SessionBillResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [fetching, setFetching] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [syncRequired, setSyncRequired] = useState(false)
  const [manualLocked, setManualLocked] = useState(false)
  const manualLockedRef = useRef(false), fetchingRef = useRef(true), latestBill = useRef<SessionBillResponse | null>(null)
  const setManualLock = useCallback((locked: boolean) => {
    manualLockedRef.current = locked; setManualLocked(locked)
    onLoadingChangeRef.current?.(locked || fetchingRef.current)
    onBillChangeRef.current?.(locked || fetchingRef.current ? null : latestBill.current)
  }, [])

  const loadBill = useCallback(async (quiet = false, refreshManualContext = false) => {
    const requestId = ++requestIdRef.current
    fetchingRef.current = true
    onLoadingChangeRef.current?.(true)
    setFetching(true)
    if (!quiet) setLoading(true)
    try {
      const result = await ecafeApi.tableSessions.getBill(sessionId)
      if (requestId === requestIdRef.current && scopeRef.current === scope) {
        setBill(result)
        latestBill.current = result
        setError('')
        setSyncRequired(false)
        if (refreshManualContext) setManualContextRevision(value => value + 1)
        onBillChangeRef.current?.(manualLockedRef.current ? null : result)
      }
      return result
    } catch (cause) {
      if (requestId === requestIdRef.current && scopeRef.current === scope) {
        setError(normalizeCaughtApiError(cause, 'Hesab yüklənmədi.').message)
        latestBill.current = null
        onBillChangeRef.current?.(null)
      }
      throw cause
    } finally {
      if (requestId === requestIdRef.current && scopeRef.current === scope) {
        setLoading(false)
        fetchingRef.current = false
        setFetching(false)
        onLoadingChangeRef.current?.(manualLockedRef.current)
      }
    }
  }, [scope, sessionId])

  useOrderInvalidation(restaurantId, sessionId, true, fetching || busy,
    () => { void loadBill(true).catch(() => {}) })

  useEffect(() => {
    setBill(null)
    setError('')
    setFeedback('')
    setSyncRequired(false)
    onBillChangeRef.current?.(null)
    void loadBill().catch(() => {})
    return () => { requestIdRef.current++; paymentCheckIdRef.current++ }
  }, [loadBill])

  useEffect(() => {
    if (previousRevisionRef.current === revision) return
    previousRevisionRef.current = revision
    void loadBill(true).catch(() => {})
  }, [loadBill, revision])

  useEffect(() => {
    const refresh = () => { if (!document.hidden && !busy && !fetching) void loadBill(true).catch(() => {}) }
    const timer = window.setInterval(refresh, 30_000)
    window.addEventListener('ecafe:notifications-refresh', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('ecafe:notifications-refresh', refresh)
    }
  }, [busy, fetching, loadBill])

  const payment = bill?.latestPayment
  const showPaymentRefresh = Boolean(bill?.isOpen && bill.enabled && payment && !payment.requiresRefund)
  const canRefreshPayment = showPaymentRefresh && !fetching && !busy && !error && !syncRequired && !manualLocked && !blockNewPayments

  async function refreshPayment() {
    if (!canRefreshPayment || !payment) return
    const checkId = ++paymentCheckIdRef.current
    const isCurrent = () => checkId === paymentCheckIdRef.current && scopeRef.current === scope
    setBusy(true)
    setFeedback('')
    setSyncRequired(true)
    onBillChangeRef.current?.(null)
    try {
      await ecafeApi.tableSessions.refreshBillPayment(sessionId, payment.id)
      if (isCurrent()) await loadBill(false, true)
    } catch (cause) {
      if (!isCurrent()) return
      setSyncRequired(true)
      onBillChangeRef.current?.(null)
      setFeedback(normalizeCaughtApiError(cause, 'Ödənişin vəziyyəti yoxlanılmadı.').message)
      void loadBill(true, true).catch(() => {})
    } finally {
      if (isCurrent()) setBusy(false)
    }
  }

  return <section className="session-bill" aria-label={i18n.t('ui.features.settlement.session_bill_panel.masa_hesabi_2a4b3c')}>
    <div className="session-bill-heading"><div><span>{i18n.t('ui.features.settlement.session_bill_panel.yekun_hesab_5746c7')}</span><h3>{i18n.t('ui.features.settlement.session_bill_panel.masa_hesabi_2a4b3c')}</h3></div><Button type="button" variant="secondary" disabled={fetching || busy} onClick={() => { setFeedback(''); void loadBill().catch(() => {}) }} aria-label={i18n.t('ui.features.settlement.session_bill_panel.hesabi_yenile_dd2ed6')} title={i18n.t('ui.features.settlement.session_bill_panel.hesabi_yenile_dd2ed6')}><RefreshCw size={17} /></Button></div>
    {loading && !bill ? <p role="status" className="session-bill-muted">{i18n.t('ui.features.settlement.session_bill_panel.hesab_yuklenir_d11ae9')}</p> : null}
    {error ? <StatusMessage tone="danger" autoHideMs={false}>{error}</StatusMessage> : null}
    {bill ? <>
      <dl className="session-bill-amounts">
        <div><dt>{i18n.t('ui.features.settlement.session_bill_panel.sifarislerin_cemi_3f4438')}</dt><dd>{money(bill.totalAmount, bill.currencyCode)}</dd></div>
        <div><dt>{i18n.t('ui.sessionBill.depositApplied')}</dt><dd>{money(bill.depositCreditAmount, bill.currencyCode)}</dd></div>
        <div><dt>{i18n.t('ui.sessionBill.additionalPaid')}</dt><dd>{money(bill.paidAmount, bill.currencyCode)}</dd></div>
        <div className="session-bill-due"><dt>{i18n.t('ui.features.settlement.session_bill_panel.qaliq_c4a16a')}</dt><dd>{money(bill.remainingAmount, bill.currencyCode)}</dd></div>
      </dl>
      {payment ? <>
        {payment.requiresRefund ? <StatusMessage tone="warning" autoHideMs={false} dismissible={false}>{i18n.t('ui.features.settlement.session_bill_panel.bu_odenis_ayrica_yoxlanmalidir_yeni_od_081f52')}</StatusMessage> : null}
        <p className="session-bill-payment">
          <span>{i18n.t('ui.features.settlement.session_bill_panel.son_odenis_9f4fa3')}</span>
          <strong>{paymentStatusLabel(payment.statusId, payment.status)}</strong>
          <span>{money(payment.amount, payment.currencyCode)}</span>
          {payment.isTest ? <span>{i18n.t('ui.managerRefund.testMode')}</span> : null}
        </p>
        {showPaymentRefresh ? <div className="session-bill-actions">
          <Button type="button" variant="secondary" disabled={!canRefreshPayment} onClick={() => void refreshPayment()}><RefreshCw size={17} />{i18n.t('ui.features.settlement.session_bill_panel.odenisi_yoxla_94280a')}</Button>
        </div> : null}
      </> : null}
      {bill.hasUnservedOrders ? <p className="session-bill-muted">{i18n.t('ui.features.settlement.session_bill_panel.hesablasma_ucun_evvel_aciq_sifarisler__67a45b')}</p> : null}
      {!bill.isOpen ? <p className="session-bill-muted">{i18n.t('ui.features.settlement.session_bill_panel.bu_sessiya_baglanib_hesab_yalniz_baxis_170d9a')}</p> : null}
      {bill.isOpen && bill.remainingAmount <= 0 && !bill.hasUnservedOrders && !payment ? <p className="session-bill-muted"><ShieldCheck size={16} /> {bill.depositCreditAmount >= bill.totalAmount && bill.totalAmount > 0
        ? i18n.t('ui.sessionBill.depositCovered', { amount: money(bill.depositCreditAmount, bill.currencyCode) })
        : i18n.t('ui.features.settlement.session_bill_panel.elave_odenis_teleb_olunmur_5491cb')}</p> : null}
      {feedback ? <StatusMessage tone="warning" autoHideMs={false}>{feedback}</StatusMessage> : null}
    </> : null}
    <ManualPaymentPanel restaurantId={Number(restaurantId)} tableSessionId={sessionId} revision={revision + manualContextRevision} timeZone={timeZone} blocked={blockNewPayments || fetching || Boolean(error) || syncRequired || busy} setLock={setManualLock} onPaymentCheckRequiredChange={onPaymentCheckRequiredChange} onApplied={() => loadBill(true)} onAccessLost={() => { requestIdRef.current++; latestBill.current = null; setBill(null); setError(i18n.t('ui.paymentsReports.accessLost')); onBillChangeRef.current?.(null) }} />
  </section>
}
