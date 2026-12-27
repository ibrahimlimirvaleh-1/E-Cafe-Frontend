import { i18n } from '../../shared/i18n/i18n'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Ban } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { ReservationBookingFacts } from '../../features/menu/ReservationBookingFacts'
import { ReservationReasonDialog } from '../../features/reservations/ReservationReasonDialog'
import { ecafeApi } from '../../shared/api/ecafeApi'
import { useAuth } from '../../shared/auth/AuthContext'
import { normalizeCaughtApiError } from '../../shared/api/httpClient'
import { useKeyedAsyncData } from '../../shared/hooks/useAsyncData'
import { Button, ButtonLink } from '../../shared/ui/Button'
import type { WorkflowAction } from '../../entities/types'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import { getReservationDepartureReasonLabel, getReservationNextStep, getReservationStatusPresentation, isReservationConfirmed } from '../../shared/lib/reservationStatus'
import { CustomerDepositCheckoutPanel } from '../../features/reservations/CustomerDepositCheckoutPanel'
import { ReservationHistoryTimeline } from '../../features/reservations/ReservationHistoryTimeline'
import { ReservationRefundPanel } from '../../features/reservations/ReservationRefundPanel'
import { ReservationLateArrivalPanel } from '../../features/reservations/ReservationLateArrivalPanel'
import { ReservationWaitingSummary } from '../../features/reservations/ReservationWaitingSummary'
import type { ReservationHistoryResponse, ReservationResponse } from '../../shared/api/ecafeApi'
import { Badge } from '../../shared/ui/Badge'
import { ScheduleOfferPanel } from '../../features/reservations/ScheduleOfferPanel'
import { CustomerReservationProducts } from '../../features/customerPreselection/CustomerReservationProducts'

export function ConfirmationPage() {
  const [searchParams] = useSearchParams()
  const { state } = useLocation()
  const reservationId = searchParams.get('reservationId')
  const listSearch = typeof state?.reservationListSearch === 'string' && state.reservationListSearch.startsWith('?')
    ? state.reservationListSearch : ''
  return <CustomerReservationDetail key={reservationId} reservationId={reservationId} listSearch={listSearch} />
}

export function CustomerReservationDetail({ reservationId, embedded = false, listSearch = '' }: { reservationId: string | null; embedded?: boolean; listSearch?: string }) {
  const { i18n: translation } = useTranslation()
  const language = translation.resolvedLanguage || translation.language
  const auth = useAuth(), { user } = auth
  const heading = useRef<HTMLHeadingElement>(null)
  const [reloadKey, setReloadKey] = useState(0)
  useEffect(() => {
    if (embedded) return
    window.scrollTo(0, 0)
    heading.current?.focus({ preventScroll: true })
  }, [embedded, reservationId])
  useEffect(() => {
    const onRefresh = () => setReloadKey((value) => value + 1)
    window.addEventListener('ecafe:notifications-refresh', onRefresh)
    return () => window.removeEventListener('ecafe:notifications-refresh', onRefresh)
  }, [])
  const [isCancelDialogOpen, setIsCancelDialogOpen] = useState(false)
  const [cancelNow, setCancelNow] = useState(Date.now())
  useEffect(() => {
    if (!isCancelDialogOpen) return
    setCancelNow(Date.now())
    const timer = window.setInterval(() => setCancelNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [isCancelDialogOpen])
  const [showDepositWaiverNotice, setShowDepositWaiverNotice] = useState(false)
  const previousReservationRef = useRef<{ id: number; depositAmount: number } | null>(null)
  const [isCancelling, setIsCancelling] = useState(false)
  const [cancelError, setCancelError] = useState('')
  const reservationScope = `${auth.scopeRevision}:${user?.userId || ''}:${reservationId || ''}`
  const { data: reservationResult, error, hasData, isLoading } = useKeyedAsyncData<{ data: ReservationResponse; language: string } | null>(
    () => reservationId
      ? ecafeApi.reservations.getById(reservationId).then((data) => ({ data, language }))
      : Promise.resolve(null),
    null,
    reservationScope,
    [reservationScope, language, reloadKey],
  )
  const reservation = reservationResult?.data ?? null
  const refundRequestIsUpdating = Boolean(reservation?.refundRequest && reservationResult?.language !== language)
  const isWaiting = Boolean(reservation?.waiting || reservation?.requiresReceptionReview)
  useEffect(() => {
    if (!isWaiting) return
    const timer = window.setInterval(() => {
      if (!document.hidden) setReloadKey((value) => value + 1)
    }, 30_000)
    return () => window.clearInterval(timer)
  }, [isWaiting])
  useEffect(() => {
    if (!reservation) return
    const previous = previousReservationRef.current
    if (previous?.id === reservation.id && previous.depositAmount > 0 && reservation.depositAmount === 0) {
      setShowDepositWaiverNotice(true)
    }
    previousReservationRef.current = { id: reservation.id, depositAmount: reservation.depositAmount }
  }, [reservation])
  const actionsScope = `${reservationScope}:${reservation?.workflowFlowCode || ''}:${reservation?.statusId || ''}:${reservation?.restaurantId || ''}`
  const { data: workflowActions } = useKeyedAsyncData<WorkflowAction[]>(
    () => reservation && reservationId && reservation.workflowFlowCode
      ? ecafeApi.workflow.actions({
          flowCode: reservation.workflowFlowCode,
          statusId: reservation.statusId,
          restaurantId: String(reservation.restaurantId),
          entityId: reservationId,
        })
      : Promise.resolve([]),
    [],
    actionsScope,
    [user?.userId, reservationId, reservation?.workflowFlowCode, reservation?.statusId, reservation?.restaurantId, reloadKey],
  )
  const { data: history, error: historyError, isLoading: historyLoading } = useKeyedAsyncData<ReservationHistoryResponse | null>(
    () => reservationId ? ecafeApi.reservations.getHistory(reservationId) : Promise.resolve(null),
    null,
    reservationScope,
    [user?.userId, reservationId, language, reloadKey],
  )

  const cancelAction = workflowActions.find((action) => action.code === 'cancel')

  async function cancelReservation(reason: string) {
    if (!reservationId || !cancelAction) {
      return
    }

    setCancelError('')
    setIsCancelling(true)
    try {
      await ecafeApi.workflow.executeAction({
        action: cancelAction,
        body: reason ? { reason } : undefined,
      })
      setIsCancelDialogOpen(false)
      setReloadKey((value) => value + 1)
      window.dispatchEvent(new Event('ecafe:notifications-refresh'))
    } catch (err) {
      setCancelError(normalizeCaughtApiError(err, 'Rezervasiya ləğv edilmədi.').message)
    } finally {
      setIsCancelling(false)
    }
  }

  const reservationPresentation = reservation
    ? getReservationStatusPresentation(reservation.status)
    : null
  const nextStep = reservation && !isWaiting && !reservation.arrivedAt && !reservation.seatedAt
    ? getReservationNextStep(reservation.status)
    : undefined
  const arrivalDeadline = reservation && !reservation.expectedArrivalAt && !reservation.arrivedAt && isReservationConfirmed(reservation.status)
    ? reservation.noShowDeadlineAt
    : null
  const extraDetails = reservation && (reservation.expectedArrivalAt || reservation.departureReason || arrivalDeadline ||
    reservation.mustVacateAt || reservation.reservationArrivalCutoffAt || reservation.holdExpiresAt)
  const Container = embedded ? 'div' : 'main'
  const Heading = embedded ? 'h2' : 'h1'
  return (
    <Container className={embedded ? 'customer-reservation-page customer-reservation-page--embedded' : 'center-page reservation-confirmation-page customer-reservation-page'}>
      {!embedded ? <Link className="customer-reservation-back" to={{ pathname: '/reservations', search: listSearch }}><ArrowLeft size={16} aria-hidden="true" />{i18n.t('ui.bookingJourney.backToReservations')}</Link> : null}
      <header className="customer-reservation-context">
        <div>
          {reservation?.restaurantName ? <p>{i18n.t('ui.customerPreselection.reservationTitle', { id: reservation.id })}</p> : null}
          <Heading ref={heading} tabIndex={embedded ? undefined : -1}>{reservation?.restaurantName || i18n.t('ui.customerPreselection.reservationTitle', { id: reservationId || '—' })}</Heading>
        </div>
        {reservationPresentation ? <Badge tone={reservationPresentation.tone}>{reservationPresentation.label}</Badge> : null}
        {nextStep && !error ? <p className="customer-reservation-next">{i18n.t(nextStep)}</p> : null}
        {reservation ? <ReservationBookingFacts reservedAt={reservation.expectedArrivalAt || reservation.reservedAt}
          timeZone={reservation.timeZone} peopleCount={reservation.peopleCount}
          tableName={reservation.tableName || i18n.t('ui.myReservations.tableNumber', { number: reservation.tableId })} depositAmount={reservation.depositAmount} /> : null}
      </header>
      {reservationId && isLoading ? <p role="status">{i18n.t('ui.pages.customer.confirmation_page.rezervasiya_detallari_yuklenir_7d166f')}</p> : null}
      {reservationId && error ? <p role="alert" className="reservation-availability-message danger">{hasData ? i18n.t('ui.pages.customer.confirmation_page.son_melumat_yenilenmedi_yeniden_yoxlan_fec2cf') : i18n.t('ui.pages.customer.confirmation_page.rezervasiya_detallari_yuklenmedi_f02787')}</p> : null}
      {reservation ? <>
        <ReservationWaitingSummary waiting={reservation.waiting} requiresReceptionReview={reservation.requiresReceptionReview} timeZone={reservation.timeZone} viewer="customer" />
        <div className="customer-reservation-actions">
              <ScheduleOfferPanel reservationId={String(reservation.id)} refreshKey={reloadKey}
                onChanged={() => setReloadKey((value) => value + 1)} />
              <ReservationLateArrivalPanel reservation={reservation} refreshKey={reloadKey} onChanged={() => setReloadKey((value) => value + 1)} />
              {reservation.depositAmount > 0 ? (
                <CustomerDepositCheckoutPanel
                  restaurantId={String(reservation.restaurantId)}
                  reservationId={String(reservation.id)}
                  amount={reservation.depositAmount}
                  onChanged={() => setReloadKey((value) => value + 1)}
                />
              ) : null}
              <ReservationRefundPanel
                reservationId={reservation.id}
                restaurantId={reservation.restaurantId}
                reservationStatusId={reservation.statusId}
                reservationFlowCode={reservation.workflowFlowCode}
                refundRequest={refundRequestIsUpdating ? null : reservation.refundRequest}
                refundRequestIsUpdating={refundRequestIsUpdating}
              />
        </div>
        <CustomerReservationProducts reservation={reservation} refreshKey={reloadKey} />
        {extraDetails ? <details className="customer-reservation-details">
              <summary>{i18n.t('ui.customerPreselection.reservationDetails')}</summary>
              <dl className="reservation-confirmation-details">
                {reservation.expectedArrivalAt ? <div><dt>{i18n.t('ui.arrival.originalReservationTime')}</dt><dd>{formatReservationDateTime(reservation.reservedAt, reservation.timeZone || undefined)}</dd></div> : null}
                {reservation.departureReason ? <div><dt>{i18n.t('ui.pages.customer.confirmation_page.ayrilma_sebebi_cf5bda')}</dt><dd>{getReservationDepartureReasonLabel(reservation.departureReason)}</dd></div> : null}
                {arrivalDeadline ? <div><dt>{i18n.t('ui.pages.customer.confirmation_page.gelis_ucun_son_vaxt_04c872')}</dt><dd>{formatReservationDateTime(arrivalDeadline, reservation.timeZone || undefined)}</dd></div> : null}
                {reservation.mustVacateAt ? <div><dt>{i18n.t('ui.pages.customer.confirmation_page.masani_tehvil_vaxti_4e00d4')}</dt><dd>{formatReservationDateTime(reservation.mustVacateAt, reservation.timeZone || undefined)}</dd></div> : null}
                {reservation.reservationArrivalCutoffAt ? <div><dt>{i18n.t('ui.arrival.reservationCutoffSnapshot')}</dt><dd>{formatReservationDateTime(reservation.reservationArrivalCutoffAt, reservation.timeZone || undefined)}</dd></div> : null}
                {reservation.holdExpiresAt ? <div><dt>{i18n.t('ui.pages.customer.confirmation_page.odenis_ucun_son_vaxt_81dc6d')}</dt><dd>{formatReservationDateTime(reservation.holdExpiresAt)}</dd></div> : null}
              </dl>
        </details> : null}
        <details className="customer-reservation-details customer-reservation-history">
          <summary>{i18n.t('ui.features.reservations.reservation_history_timeline.rezervasiya_tarixcesi_9a2c1c')}</summary>
          {historyLoading ? <p role="status">{i18n.t('ui.bookingJourney.historyLoading')}</p>
            : historyError ? <p role="alert">{i18n.t('ui.bookingJourney.historyFailed')}</p>
            : <ReservationHistoryTimeline showHeading={false} items={history?.items || []} currentStatus={reservation.status} arrivedAt={history?.arrivedAt ?? reservation.arrivedAt} seatedAt={history?.seatedAt ?? reservation.seatedAt} requiresReceptionReview={reservation.requiresReceptionReview} timeZone={reservation.timeZone || undefined} />}
        </details>
        <div className="customer-reservation-footer">
              <ButtonLink variant="secondary" to={`/tracking/${reservation.id}`}>{i18n.t('ui.pages.customer.confirmation_page.rezervasiyani_izle_829de4')}</ButtonLink>
              {cancelAction ? (
                  <Button
                    onClick={() => {
                      setCancelError('')
                      setIsCancelDialogOpen(true)
                    }}
                    variant="danger"
                  >
                    <Ban size={17} />
                    {cancelAction.label}
                  </Button>
              ) : null}
        </div>
      </> : null}
      <ReservationReasonDialog
        confirmLabel={i18n.t('ui.pages.customer.confirmation_page.rezervasiyani_legv_et_e4a3cc')}
        description={reservation?.hasConfirmedDeposit
          ? reservation.canCancelWithRefund && new Date(reservation.refundCancellationDeadlineAt || '').getTime() > cancelNow
            ? `İndi ləğv etsəniz depozitin tam geri ödənişini tələb edə bilərsiniz. Geri ödəniş üçün son ləğv vaxtı: ${formatReservationDateTime(reservation.refundCancellationDeadlineAt)}. Pul ayrıca geri ödəniş prosesi ilə qaytarılır.`
            :i18n.t('ui.pages.customer.confirmation_page.rezervasiya_legv_edilecek_ve_masa_azad_902576')
          :i18n.t('ui.pages.customer.confirmation_page.rezervasiya_legv_edilecek_ve_masa_azad_3d1fef')}
        error={cancelError}
        isOpen={isCancelDialogOpen}
        isSubmitting={isCancelling}
        onClose={() => setIsCancelDialogOpen(false)}
        onConfirm={(reason) => {
          void cancelReservation(reason)
        }}
        showReason
        title={i18n.t('ui.pages.customer.confirmation_page.rezervasiyani_legv_edirsiniz_a91268')}
      />
      {showDepositWaiverNotice ? (
        <div className="modal-backdrop reservation-action-backdrop" role="presentation">
          <section aria-labelledby="deposit-waiver-notice-title" aria-modal="true" className="reservation-action-dialog" role="dialog">
            <div className="reservation-action-dialog-body">
              <h2 id="deposit-waiver-notice-title">{i18n.t('ui.pages.customer.confirmation_page.depozit_telebi_legv_edildi_37ba61')}</h2>
              <p>{i18n.t('ui.pages.customer.confirmation_page.restoran_bu_rezervasiya_ucun_depozitde_424c75')}</p>
            </div>
            <footer className="reservation-action-dialog-actions">
              <Button onClick={() => setShowDepositWaiverNotice(false)} type="button">{i18n.t('ui.pages.customer.confirmation_page.basa_dusdum_4b99ad')}</Button>
            </footer>
          </section>
        </div>
      ) : null}
    </Container>
  )
}
