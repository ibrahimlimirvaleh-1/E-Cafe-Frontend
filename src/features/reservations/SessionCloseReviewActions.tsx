import { i18n } from '../../shared/i18n/i18n'
import { CheckCircle2, Clock3 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ecafeApi } from '../../shared/api/ecafeApi'
import type { SessionBillResponse } from '../../shared/api/ecafeApi'
import { normalizeCaughtApiError } from '../../shared/api/httpClient'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import { paymentStatusId } from '../../shared/lib/paymentStatus'
import { Button } from '../../shared/ui/Button'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { SessionBillPanel } from '../settlement/SessionBillPanel'
import { ReservationReasonDialog } from './ReservationReasonDialog'
import { SessionContinueDialog } from './SessionContinueDialog'
import './session-close-review.css'
import { useAuth } from '../../shared/auth/AuthContext'
import { ApiError } from '../../shared/api/httpClient'
import { walkInSessionStatus } from '../walkIn/walkInIntent'

type Props = {
  id?: string
  restaurantId: string
  reservationId: number | null
  sessionId: number | null
  canComplete: boolean
  completeAs: 'manager' | 'waiter'
  canContinue: boolean
  requiresReview: boolean
  reviewDueAt: string | null
  reviewConfirmedAt: string | null
  timeZone?: string | null
  onChanged: (message: string) => void
  deferBill?: boolean
  onBillChange?: (bill: SessionBillResponse | null) => void
  onBillLoadingChange?: (loading: boolean) => void
  onPaymentCheckRequiredChange?: (required: boolean) => void
  billRevision?: number
}

export function SessionCloseReviewActions({ id, restaurantId, reservationId, sessionId, canComplete, completeAs, canContinue, requiresReview, reviewDueAt, reviewConfirmedAt, timeZone, onChanged, deferBill = false, onBillChange, onBillLoadingChange, onPaymentCheckRequiredChange, billRevision }: Props) {
  const { user, scopeRevision, isCurrentSession } = useAuth()
  const canCompleteSession = canComplete && (reservationId !== null || user?.roleId === '3' || user?.roleId === '4')
  const scope = `${user?.userId}:${scopeRevision}:${restaurantId}:${sessionId}`
  const owner = useRef(scope); owner.current = scope
  const mounted = useRef(false), inFlight = useRef(false)
  const [closeUncertain, setCloseUncertain] = useState(false)
  const current = () => Boolean(mounted.current && owner.current === scope && user && (user.roleId === '1' || user.restaurantId === restaurantId) && isCurrentSession(user.userId, scopeRevision.split(':')[0], user.roleId, user.restaurantId))
  const [dialog, setDialog] = useState<'complete' | 'continue' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [showBill, setShowBill] = useState(!deferBill)
  const [bill, setBill] = useState<SessionBillResponse | null>(null)
  const [billLoading, setBillLoading] = useState(true)
  const [billRevisionAtLoad, setBillRevisionAtLoad] = useState(billRevision)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  useEffect(() => { inFlight.current = false; setBusy(false); setDialog(null); setCloseUncertain(false); setError(''); setBill(null); setBillLoading(true) }, [scope])
  function updateBill(next: SessionBillResponse | null) {
    setBill(next)
    setBillRevisionAtLoad(billRevision)
    onBillChange?.(next)
  }
  function updateBillLoading(loading: boolean) {
    setBillLoading(loading)
    onBillLoadingChange?.(loading)
  }
  const canCloseBill = Boolean(bill && sessionId !== null && bill.tableSessionId === sessionId && bill.isOpen &&
    bill.canClose && bill.remainingAmount <= 0 && !bill.hasUnservedOrders && !billLoading && billRevisionAtLoad === billRevision)

  // Bağlama və davam qərarları yalnız açıq istifadəçi təsdiqindən sonra göndərilir.
  async function complete() {
    if (inFlight.current || !current() || !canCompleteSession || sessionId === null || !closeUncertain && (!bill || billLoading || billRevisionAtLoad !== billRevision)) return
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      if (!closeUncertain || reservationId !== null) {
        const latestBill = await ecafeApi.tableSessions.getBill(sessionId)
        if (!current()) return
        updateBill(latestBill)
        if (latestBill.tableSessionId !== sessionId || !latestBill.isOpen || !latestBill.canClose || latestBill.remainingAmount > 0 || latestBill.hasUnservedOrders) {
          setDialog(null)
          setShowBill(true)
          window.dispatchEvent(new Event('ecafe:notifications-refresh'))
          setError(latestBill.hasUnservedOrders
            ? 'Sifarişlər təqdim edilməyib. Xidməti bitirməzdən əvvəl sifarişləri tamamlayın.'
            : latestBill.latestPayment?.statusId === paymentStatusId.pending
              ? 'Ödəniş hələ gözləmədədir. Nəticəsini yoxlayın.'
              : 'Masa hesabı tam ödənilməyib. Qalıq məbləği yoxlayın.')
          return
        }
      }
      if (reservationId === null) {
        const closed = await (completeAs === 'manager' ? ecafeApi.tableSessions.completeWalkInForRestaurant(restaurantId, sessionId) : ecafeApi.tableSessions.completeWalkIn(restaurantId, sessionId))
        if (!current()) return
        if (closed.id !== sessionId || closed.restaurantId !== Number(restaurantId) || closed.reservationId !== null || closed.statusId !== walkInSessionStatus.closed) throw new Error(i18n.t('ui.walkIn.invalidResponse'))
      } else if (completeAs === 'waiter') await ecafeApi.reservations.completeService(restaurantId, String(reservationId))
      else await ecafeApi.reservations.completeSession(restaurantId, String(reservationId))
      if (!current()) return
      setCloseUncertain(false)
      setDialog(null)
      onChanged('Masa xidməti bitirildi.')
      window.dispatchEvent(new Event('ecafe:notifications-refresh'))
    } catch (caught) {
      if (!current()) return
      const uncertain = reservationId === null && (!(caught instanceof ApiError) || caught.statusCode === 0 || caught.statusCode >= 500 || caught.statusCode === 429)
      setCloseUncertain(uncertain)
      if (uncertain) setDialog(null)
      updateBill(null)
      window.dispatchEvent(new Event('ecafe:notifications-refresh'))
      setError(uncertain ? i18n.t('ui.walkIn.closeUnknown') : normalizeCaughtApiError(caught, 'Masa xidməti bitirilə bilmədi.').message)
    } finally {
      if (current()) { inFlight.current = false; setBusy(false) }
    }
  }

  async function continueService(reviewAgainAt: string, reason: string) {
    if (inFlight.current || !current() || !canContinue || sessionId === null) return
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      await ecafeApi.tableSessions.continueService(restaurantId, sessionId, reviewAgainAt, reason)
      if (!current()) return
      setDialog(null)
      onChanged('Xidmətin davam etməsi qeyd edildi.')
      window.dispatchEvent(new Event('ecafe:notifications-refresh'))
    } catch (caught) {
      if (!current()) return
      setError(normalizeCaughtApiError(caught, 'Xidmətin davamı qeyd edilə bilmədi.').message)
    } finally {
      if (current()) { inFlight.current = false; setBusy(false) }
    }
  }

  if (!requiresReview && !canCompleteSession && !reviewConfirmedAt && sessionId === null) return null

  return <div className="session-close-review" id={id}>
    {requiresReview ? <div className="session-close-review-warning" role="status">
      <Clock3 size={18} aria-hidden="true" />
      <div><strong>{i18n.t('ui.features.reservations.session_close_review_actions.baglanmasi_yoxlanmalidir_87b96f')}</strong>
        {reviewDueAt ? <span>{i18n.t('ui.features.reservations.session_close_review_actions.yoxlama_vaxti_64fbc1')} {formatReservationDateTime(reviewDueAt, timeZone || undefined)}</span> : null}
      </div>
    </div> : null}
    {reviewConfirmedAt ? <p className="session-close-review-confirmed">{i18n.t('ui.features.reservations.session_close_review_actions.xidmetin_davami_qeyd_edilib_44287b')} {formatReservationDateTime(reviewConfirmedAt, timeZone || undefined)}</p> : null}
    {sessionId !== null && showBill ? <SessionBillPanel key={scope} restaurantId={restaurantId} sessionId={sessionId} revision={billRevision} timeZone={timeZone || undefined} blockNewPayments={busy || closeUncertain} onBillChange={updateBill} onLoadingChange={updateBillLoading} onPaymentCheckRequiredChange={onPaymentCheckRequiredChange} /> : null}
    {canCompleteSession || canContinue ? <div className="session-close-review-buttons">
      {canCompleteSession && !showBill ? <Button type="button" variant="secondary" onClick={() => setShowBill(true)}><CheckCircle2 size={17} />{i18n.t('ui.features.reservations.session_close_review_actions.hesabi_yoxla_f100b8')}</Button> : null}
      {canCompleteSession && showBill ? <Button type="button" disabled={busy || (!canCloseBill && !closeUncertain)} onClick={() => { setError(''); if (closeUncertain) void complete(); else setDialog('complete') }} title={!canCloseBill && !closeUncertain ?i18n.t('ui.features.reservations.session_close_review_actions.yalniz_hesablasma_tamamlandiqdan_sonra_26733c') : undefined}><CheckCircle2 size={17} />{i18n.t(closeUncertain ? 'ui.walkIn.retryClose' : 'ui.features.reservations.session_close_review_actions.xidmeti_bitir_4c724c')}</Button> : null}
      {canContinue ? <Button type="button" variant="secondary" disabled={busy} onClick={() => { setError(''); setDialog('continue') }}><Clock3 size={17} />{i18n.t('ui.features.reservations.session_close_review_actions.xidmet_davam_edir_25ab84')}</Button> : null}
    </div> : null}
    {error && !dialog ? <StatusMessage tone="danger" autoHideMs={false}>{error}</StatusMessage> : null}
    <ReservationReasonDialog isOpen={dialog === 'complete'} title={i18n.t('ui.features.reservations.session_close_review_actions.masa_xidmeti_bitirilsin_4f200d')} description={`${i18n.t('ui.features.reservations.session_close_review_actions.qonaqlarin_masadan_ayrildigini_ve_hesa_aabcca')} ${bill ? i18n.t('ui.sessionClose.billSummary', { deposit: `${bill.depositCreditAmount.toFixed(2)} ${bill.currencyCode}`, paid: `${bill.paidAmount.toFixed(2)} ${bill.currencyCode}`, remaining: `${bill.remainingAmount.toFixed(2)} ${bill.currencyCode}` }) : ''}`} confirmLabel={i18n.t('ui.features.reservations.session_close_review_actions.xidmeti_bitir_4c724c')} confirmVariant="primary" isSubmitting={busy} error={dialog === 'complete' ? error : ''} requireReason={false} showReason={false} onClose={() => { if (!busy) setDialog(null) }} onConfirm={() => void complete()} />
    <SessionContinueDialog isOpen={dialog === 'continue'} isSubmitting={busy} error={dialog === 'continue' ? error : ''} onClose={() => { if (!busy) setDialog(null) }} onConfirm={(reviewAgainAt, reason) => void continueService(reviewAgainAt, reason)} />
  </div>
}
