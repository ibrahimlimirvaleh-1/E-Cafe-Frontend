import { i18n } from '../../shared/i18n/i18n'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Ban, CalendarDays, CheckCircle2, CircleDollarSign, Clock3, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation, useParams, useSearchParams } from 'react-router-dom'
import { ManagerDepositPaymentPanel } from '../../features/reservations/ManagerDepositPaymentPanel'
import { ReservationHistoryTimeline } from '../../features/reservations/ReservationHistoryTimeline'
import { ReservationReasonDialog } from '../../features/reservations/ReservationReasonDialog'
import { RestaurantRefundPanel } from '../../features/reservations/RestaurantRefundPanel'
import { ReservationArrivalSummary } from '../../features/reservations/ReservationArrivalSummary'
import { ReservationWaitingSummary } from '../../features/reservations/ReservationWaitingSummary'
import { ReservationSelectionPanel } from '../../features/reservationSelection/ReservationSelectionPanel'
import { ArrivalOfferEntry } from '../../features/arrivalOffer/ArrivalOfferEntry'
import { OrderConversionEntry } from '../../features/orderConversion/OrderConversionEntry'
import { ReservationWaitingManagement } from '../../features/reservations/ReservationWaitingManagement'
import { SessionCloseReviewActions } from '../../features/reservations/SessionCloseReviewActions'
import type { ReservationHistoryResponse, ReservationResponse } from '../../shared/api/ecafeApi'
import { ecafeApi } from '../../shared/api/ecafeApi'
import { useAuth } from '../../shared/auth/AuthContext'
import { isInRole, RoleIds } from '../../shared/auth/authz'
import { useKeyedAsyncData } from '../../shared/hooks/useAsyncData'
import { normalizeCaughtApiError } from '../../shared/api/httpClient'
import { Badge } from '../../shared/ui/Badge'
import { Button, ButtonLink } from '../../shared/ui/Button'
import { PageHeader } from '../../shared/ui/PageHeader'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import type { WorkflowAction } from '../../entities/types'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import { getReservationDepartureReasonLabel, getReservationStatusPresentation, isReservationConfirmed } from '../../shared/lib/reservationStatus'

export function RestaurantReservationDetailPage() {
  const { i18n: translation } = useTranslation()
  const language = translation.resolvedLanguage || translation.language
  const { user } = useAuth()
  const location = useLocation()
  const { reservationId = '' } = useParams()
  const [searchParams] = useSearchParams()
  const restaurantId = searchParams.get('restaurantId') || user?.restaurantId || user?.profiles[0]?.restaurantId || ''
  const [reloadKey, setReloadKey] = useState(0)
  useEffect(() => {
    const onRefresh = () => setReloadKey((value) => value + 1)
    window.addEventListener('ecafe:notifications-refresh', onRefresh)
    return () => window.removeEventListener('ecafe:notifications-refresh', onRefresh)
  }, [])
  const [actionName, setActionName] = useState('')
  const [actionError, setActionError] = useState('')
  const [actionMessage, setActionMessage] = useState('')
  const [pendingAction, setPendingAction] = useState<WorkflowAction | null>(null)
  const reservationScope = `${user?.userId || ''}:${restaurantId}:${reservationId}`
  const { data: reservation, error, isLoading } = useKeyedAsyncData<ReservationResponse | null>(
    () => restaurantId && reservationId ? ecafeApi.reservations.getForRestaurant(restaurantId, reservationId) : Promise.resolve(null),
    null,
    reservationScope,
    [user?.userId, restaurantId, reservationId, language, reloadKey],
  )
  useEffect(() => {
    if (location.hash !== '#session-close-review' || isLoading || !reservation?.requiresSessionCloseReview) return
    document.getElementById('session-close-review')?.scrollIntoView({ block: 'start' })
  }, [location.key, location.hash, isLoading, reservation?.requiresSessionCloseReview])
  const isWaiting = Boolean(reservation?.waiting || reservation?.requiresReceptionReview)
  useEffect(() => {
    if (!isWaiting) return
    const timer = window.setInterval(() => {
      if (!document.hidden) setReloadKey((value) => value + 1)
    }, 30_000)
    return () => window.clearInterval(timer)
  }, [isWaiting])
  const actionsScope = `${reservationScope}:${reservation?.workflowFlowCode || ''}:${reservation?.statusId || ''}`
  const { data: workflowActions } = useKeyedAsyncData<WorkflowAction[]>(
    () => reservation && restaurantId && reservationId && reservation.workflowFlowCode
      ? ecafeApi.workflow.actions({
          flowCode: reservation.workflowFlowCode,
          statusId: reservation.statusId,
          restaurantId,
          entityId: reservationId,
        })
      : Promise.resolve([]),
    [],
    actionsScope,
    [user?.userId, restaurantId, reservationId, reservation?.workflowFlowCode, reservation?.statusId, reloadKey],
  )
  const { data: history } = useKeyedAsyncData<ReservationHistoryResponse | null>(
    () => restaurantId && reservationId
      ? ecafeApi.reservations.getHistoryForRestaurant(restaurantId, reservationId)
      : Promise.resolve(null),
    null,
    reservationScope,
    [user?.userId, restaurantId, reservationId, language, reloadKey],
  )
  const visibleActions = workflowActions.filter((action) =>
    !['sendPaymentInstruction', 'submitPaymentProof', 'approvePaymentProof', 'rejectPaymentProof', 'checkIn'].includes(action.code))

  function getActionVariant(action: WorkflowAction) {
    if (action.code === 'cancel') {
      return 'danger' as const
    }

    return 'primary' as const
  }

  async function runAction(action: WorkflowAction, body?: unknown, onSuccess?: () => void) {
    setActionError('')
    setActionMessage('')
    setActionName(action.code)

    try {
      const result = await ecafeApi.workflow.executeAction({ action, body })
      const payload = result.data && typeof result.data === 'object' ? result.data as { message?: unknown } : null
      setActionMessage(typeof payload?.message === 'string' ? payload.message : `${action.label} icra edildi.`)
      onSuccess?.()
      window.dispatchEvent(new Event('ecafe:notifications-refresh'))
      setReloadKey((value) => value + 1)
    } catch (err) {
      setActionError(normalizeCaughtApiError(err, 'Əməliyyat icra olunmadı.').message)
    } finally {
      setActionName('')
    }
  }

  function requestAction(action: WorkflowAction) {
    setActionError('')
    setActionMessage('')
    if (action.requiresConfirmation) {
      setPendingAction(action)
      return
    }

    void runAction(action)
  }

  if (isLoading) return <main className="admin-page narrow"><p className="online-only">{i18n.t('ui.pages.admin.restaurant_reservation_detail_page.rezervasiya_yuklenir_7b31d9')}</p></main>
  if (error || !reservation) {
    return <main className="admin-page narrow"><StatusMessage tone="danger" autoHideMs={false}>{error || 'Rezervasiya tapılmadı.'}</StatusMessage></main>
  }

  const presentation = getReservationStatusPresentation(reservation.status)

  return (
    <main className="admin-page narrow reservation-detail-page">
      {error ? <StatusMessage tone="warning" autoHideMs={false}>{error}</StatusMessage> : null}
      <PageHeader eyebrow={i18n.t('ui.pages.admin.restaurant_reservation_detail_page.rezervasiya_detali_4dd36f')} title={`Rezervasiya #${reservation.id}`} description={reservation.customerName || 'Müştəri rezervasiyası'} />
      <div className="reservation-detail-layout">
        <div className="reservation-detail-main">
      <section className="reservation-detail-card">
        <div className="reservation-detail-card-header">
          <div>
            <span className="reservation-card-kicker">{reservation.restaurantName || 'Restoran'}</span>
            <h2>{reservation.tableName || `Masa ${reservation.tableId}`}</h2>
          </div>
          <Badge tone={presentation.tone}>{presentation.label}</Badge>
        </div>
        <div className="reservation-detail-grid">
          <div><CalendarDays size={17} /><span><small>{i18n.t('ui.pages.admin.restaurant_reservation_detail_page.gelis_vaxti_449387')}</small><strong>{formatReservationDateTime(reservation.reservedAt, reservation.timeZone || undefined)}</strong></span></div>
          <div><Users size={17} /><span><small>{i18n.t('ui.pages.admin.restaurant_reservation_detail_page.qonaq_sayi_012aa3')}</small><strong>{i18n.t('ui.count.guests', { count: reservation.peopleCount })}</strong></span></div>
          <div><Clock3 size={17} /><span><small>{i18n.t('ui.pages.admin.restaurant_reservation_detail_page.depozit_4a14b8')}</small><strong>{reservation.depositAmount > 0 ? `${reservation.depositAmount.toFixed(2)} AZN` :i18n.t('ui.pages.admin.restaurant_reservation_detail_page.teleb_olunmur_46f021')}</strong></span></div>
          {reservation.mustVacateAt ? <div><Clock3 size={17} /><span><small>{i18n.t('ui.pages.admin.restaurant_reservation_detail_page.masani_tehvil_vaxti_4e00d4')}</small><strong>{formatReservationDateTime(reservation.mustVacateAt, reservation.timeZone || undefined)}</strong></span></div> : null}
          {isReservationConfirmed(reservation.status) && !reservation.arrivedAt ? <div><Clock3 size={17} /><span><small>{i18n.t('ui.pages.admin.restaurant_reservation_detail_page.gelis_ucun_son_vaxt_04c872')}</small><strong>{formatReservationDateTime(reservation.noShowDeadlineAt, reservation.timeZone || undefined)}</strong></span></div> : null}
          {reservation.holdExpiresAt || reservation.restaurantResponseExpiresAt ? (
            <div><Clock3 size={17} /><span><small>{reservation.holdExpiresAt ?i18n.t('ui.pages.admin.restaurant_reservation_detail_page.odenis_ucun_son_vaxt_81dc6d') :i18n.t('ui.pages.admin.restaurant_reservation_detail_page.cavab_ucun_son_vaxt_730429')}</small><strong>{formatReservationDateTime(reservation.holdExpiresAt || reservation.restaurantResponseExpiresAt)}</strong></span></div>
          ) : null}
          {reservation.arrivedAt ? <div><CheckCircle2 size={17} /><span><small>{i18n.t('ui.pages.admin.restaurant_reservation_detail_page.restorana_gelib_682014')}</small><strong>{formatReservationDateTime(reservation.arrivedAt, reservation.timeZone || undefined)}</strong></span></div> : null}
          {reservation.seatedAt ? <div><CheckCircle2 size={17} /><span><small>{i18n.t('ui.pages.admin.restaurant_reservation_detail_page.masaya_eylesib_949740')}</small><strong>{formatReservationDateTime(reservation.seatedAt, reservation.timeZone || undefined)}</strong></span></div> : null}
          {reservation.departureReason ? <div><Ban size={17} /><span><small>{i18n.t('ui.pages.admin.restaurant_reservation_detail_page.ayrilma_sebebi_cf5bda')}</small><strong>{getReservationDepartureReasonLabel(reservation.departureReason)}</strong></span></div> : null}
        </div>
        <ReservationArrivalSummary reservation={reservation} />
        <ReservationWaitingSummary waiting={reservation.waiting} requiresReceptionReview={reservation.requiresReceptionReview} timeZone={reservation.timeZone} viewer="manager" />
        {(visibleActions.length > 0 || actionError || actionMessage) ? (
          <div className="reservation-detail-actions">
            <div>
              <span className="section-eyebrow">{i18n.t('ui.pages.admin.restaurant_reservation_detail_page.novbeti_addim_0c31d9')}</span>
              <strong>{i18n.t('ui.pages.admin.restaurant_reservation_detail_page.rezervasiya_emeliyyati_80378d')}</strong>
            </div>
            <div className="action-row">
              {visibleActions.map((action) => (
                <Button
                  disabled={Boolean(actionName)}
                  key={`${action.code}-${action.endpoint}`}
                  onClick={() => requestAction(action)}
                  variant={getActionVariant(action)}
                >
                  {action.code === 'cancel'
                    ? <Ban size={17} />
                    : action.code === 'waiveDeposit'
                        ? <CircleDollarSign size={17} />
                      : <CheckCircle2 size={17} />}
                  {actionName === action.code ?i18n.t('ui.pages.admin.restaurant_reservation_detail_page.icra_olunur_e4744c') : action.label}
                </Button>
              ))}
            </div>
            {actionError ? <StatusMessage tone="danger">{actionError}</StatusMessage> : null}
            {actionMessage ? <StatusMessage tone="success">{actionMessage}</StatusMessage> : null}
          </div>
        ) : null}
      </section>
      {isInRole(user, [RoleIds.Manager, RoleIds.Owner], restaurantId) && reservation.tableSessionId !== null ?
        <SessionCloseReviewActions id="session-close-review" restaurantId={restaurantId} reservationId={reservation.id} sessionId={reservation.tableSessionId}
          canComplete={reservation.canCompleteSession} completeAs="manager" canContinue={reservation.requiresSessionCloseReview}
          requiresReview={reservation.requiresSessionCloseReview} reviewDueAt={reservation.sessionCloseReviewDueAt}
          reviewConfirmedAt={reservation.sessionCloseReviewConfirmedAt} timeZone={reservation.timeZone}
          onChanged={(message) => { setActionMessage(message); setReloadKey((value) => value + 1) }} /> : null}
      {isInRole(user, [RoleIds.Manager, RoleIds.Owner], restaurantId) && (reservation.waiting || reservation.requiresReceptionReview) ?
        <ReservationWaitingManagement key={`waiting:${reservation.id}`} reservation={reservation} restaurantId={restaurantId}
          onChanged={(message) => { setActionMessage(message); setReloadKey((value) => value + 1) }} /> : null}
      <RestaurantRefundPanel key={`refund:${reservation.id}`} reservationId={String(reservation.id)} restaurantId={restaurantId} />
      {reservation.depositAmount > 0 && isInRole(user, [RoleIds.Manager, RoleIds.Owner], restaurantId) ? (
        <ManagerDepositPaymentPanel
          restaurantId={restaurantId}
          reservationId={String(reservation.id)}
          amount={`${reservation.depositAmount.toFixed(2)} AZN`}
        />
      ) : null}
        <nav className="reservation-detail-footer" aria-label={i18n.t('ui.pages.admin.restaurant_reservation_detail_page.rezervasiya_naviqasiyasi_b13067')}>
          <ButtonLink variant="secondary" to={`/admin/reservations?restaurantId=${restaurantId}`}>
            <ArrowLeft size={17} /> {i18n.t('ui.pages.admin.restaurant_reservation_detail_page.rezervasiyalara_qayit_4f1154')}
          </ButtonLink>
        </nav>
        </div>
        <ReservationHistoryTimeline items={history?.items || []} viewer="manager" currentStatus={reservation.status} arrivedAt={history?.arrivedAt ?? reservation.arrivedAt} seatedAt={history?.seatedAt ?? reservation.seatedAt} requiresReceptionReview={reservation.requiresReceptionReview} timeZone={reservation.timeZone || undefined} />
      </div>
      <ReservationSelectionPanel reservationId={reservation.id} restaurantId={reservation.restaurantId} depositAmount={reservation.depositAmount} viewer="restaurant" />
      <ArrivalOfferEntry reservationId={reservation.id} restaurantId={reservation.restaurantId} depositAmount={reservation.depositAmount} timeZone={reservation.timeZone} viewer="restaurant" />
      <OrderConversionEntry reservationId={reservation.id} restaurantId={reservation.restaurantId} depositAmount={reservation.depositAmount} timeZone={reservation.timeZone} viewer="restaurant" />
      <ReservationReasonDialog
        confirmLabel={pendingAction?.label || 'Təsdiqlə'}
        description={pendingAction?.code === 'waiveDeposit'
          ?i18n.t('ui.pages.admin.restaurant_reservation_detail_page.odenis_melumati_gonderilmeyibse_depozi_fb4ab5')
          :i18n.t('ui.pages.admin.restaurant_reservation_detail_page.bu_emeliyyat_rezervasiyanin_backend_wo_8fe9e8')}
        error={pendingAction ? actionError : ''}
        isOpen={Boolean(pendingAction)}
        isSubmitting={Boolean(pendingAction && actionName === pendingAction.code)}
        onClose={() => setPendingAction(null)}
        onConfirm={(reason) => {
          if (!pendingAction) return
          void runAction(pendingAction, reason ? { reason } : undefined, () => setPendingAction(null))
        }}
        confirmVariant={pendingAction ? getActionVariant(pendingAction) : 'primary'}
        requireReason={pendingAction?.requiresReason || false}
        showReason={pendingAction?.requiresReason || false}
        title={pendingAction?.code === 'waiveDeposit' ?i18n.t('ui.pages.admin.restaurant_reservation_detail_page.bu_rezervasiya_ucun_depozitden_imtina__5e9dcb') :i18n.t('ui.pages.admin.restaurant_reservation_detail_page.emeliyyati_tesdiqleyirsiniz_306a81')}
      />
    </main>
  )
}
