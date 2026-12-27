import { i18n } from '../../shared/i18n/i18n'
import { ArrowRight, CheckCircle2, Users } from 'lucide-react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLayoutEffect, useRef, useState } from 'react'
import { ReservationPreorderDialog } from '../../features/menu/ReservationPreorderDialog'
import { ReservationDepositReviewDialog } from '../../features/menu/ReservationDepositReviewDialog'
import {
  getReservationErrorMessage,
  isCustomerDailyReservationLimit,
  isDepositAmountChanged,
  isReservationArrivalCutoffPassed,
  isTableReservationConflict,
} from '../../features/menu/reservationErrors'
import { ReservationStepper } from '../../features/menu/ReservationStepper'
import { ReservationBookingFacts } from '../../features/menu/ReservationBookingFacts'
import { getAvailabilityMessage, isAvailabilityBookable } from '../../features/menu/reservationAvailability'
import { ecafeApi, type TableAvailabilityResponse } from '../../shared/api/ecafeApi'
import { useAsyncData } from '../../shared/hooks/useAsyncData'
import { PageHeader } from '../../shared/ui/PageHeader'
import { Button } from '../../shared/ui/Button'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { getCurrentLanguage } from '../../shared/i18n/i18n'
import { getIntlLocale } from '../../shared/i18n/language'
import { useAuth } from '../../shared/auth/AuthContext'
import { RoleIds } from '../../shared/auth/authz'
import { useBookingPreselection } from '../../features/preselection/useBookingPreselection'
import { readInitialPointer } from '../../features/reservationCreation/initialSelectionIntent'
import { InitialSelectionRecoveryError } from '../../features/reservationCreation/InitialSelectionRecoveryError'
import { usePublicPanoramas } from '../../features/tablePanorama/usePublicPanoramas'
import { TablePanoramaPhoto } from '../../features/tablePanorama/TablePanoramaPhoto'

function formatTime(value?: string | null, timeZone?: string) {
  if (!value) return '-'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'

  try {
    return new Intl.DateTimeFormat(getIntlLocale(getCurrentLanguage()), {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(date)
  } catch {
    return new Intl.DateTimeFormat(getIntlLocale(getCurrentLanguage()), {
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(date)
  }
}

export function TableSelectionPage() {
  const { restaurantId } = useParams()
  const [params] = useSearchParams()
  const { scopeRevision } = useAuth()
  return <TableSelection key={JSON.stringify([scopeRevision, restaurantId, params.get('reservedAt'), params.get('peopleCount')])} />
}

function TableSelection() {
  const { restaurantId = 'saffron-premium' } = useParams()
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const reservedAt = searchParams.get('reservedAt') || ''
  const parsedPeopleCount = Number(searchParams.get('peopleCount') || '1')
  const peopleCount = Number.isFinite(parsedPeopleCount) && parsedPeopleCount > 0 ? parsedPeopleCount : 1
  const auth = useAuth()
  const attempt = useRef<AbortController | null>(null)
  useLayoutEffect(() => () => {
    attempt.current?.abort()
    attempt.current = null
  }, [])
  const panoramaTarget = usePublicPanoramas(restaurantId, Boolean(reservedAt))
  const preselection = useBookingPreselection(restaurantId)
  const { canChooseProducts } = preselection
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null)
  const [isCreatingReservation, setIsCreatingReservation] = useState(false)
  const [latestDepositAmount, setLatestDepositAmount] = useState<number | null>(null)
  const [pendingDepositAmount, setPendingDepositAmount] = useState<number | null>(null)
  const [acceptsLimitedSeating, setAcceptsLimitedSeating] = useState(false)
  const [reservationError, setReservationError] = useState('')
  const [reservationErrorTone, setReservationErrorTone] = useState<'danger' | 'warning'>('danger')
  const [unavailableTableIds, setUnavailableTableIds] = useState<Set<string>>(new Set())
  const [availabilityReload, setAvailabilityReload] = useState(0)
  const { data: availability, error: availabilityError, isLoading } = useAsyncData<TableAvailabilityResponse | null>(
    async (signal) => {
      if (!reservedAt) {
        return null
      }

      return ecafeApi.tables.checkAvailability(restaurantId, reservedAt, signal)
    },
    null,
    [restaurantId, reservedAt, peopleCount, availabilityReload],
  )
  const displayedDepositAmount = !isLoading && !availabilityError ? latestDepositAmount ?? availability?.depositAmount : undefined

  if (!reservedAt) {
    return (
      <main className="page">
        <ReservationStepper activeStep={1} />
        <PageHeader
          eyebrow={i18n.t('ui.pages.customer.table_selection_page.rezervasiya_9cf147')}
          title={i18n.t('ui.pages.customer.table_selection_page.evvel_gelis_vaxtini_sec_8baee1')}
        />
        <Link className="ui-button ui-button-primary" to={`/restaurants/${restaurantId}/reserve`}>{i18n.t('ui.pages.customer.table_selection_page.vaxt_secimine_kec_573f46')}</Link>
      </main>
    )
  }

  const handleTableSelect = (tableId: string) => {
    if (!availability || !isAvailabilityBookable(availability) || isCreatingReservation) return
    if (displayedDepositAmount === undefined) {
      setReservationError(i18n.t('ui.bookingJourney.quoteUnavailable'))
      return
    }
    setReservationError('')
    setReservationErrorTone('danger')
    preselection.refresh()
    setSelectedTableId(tableId)
    setAcceptsLimitedSeating(false)
  }

  const refreshSelectionAvailability = async (signal: AbortSignal, isCurrent: () => boolean) => {
    const current = await ecafeApi.tables.checkAvailability(restaurantId, reservedAt, signal)
    if (!isCurrent()) return null
    if (!isAvailabilityBookable(current) || (current.tables.length > 0 && !current.tables.some((table) => table.id === selectedTableId))) {
      setSelectedTableId(null)
      setPendingDepositAmount(null)
      setLatestDepositAmount(null)
      setAvailabilityReload((value) => value + 1)
      setReservationErrorTone('warning')
      setReservationError(getAvailabilityMessage(current))
      return null
    }
    return current
  }

  const createReservation = async (depositAmount: number, signal: AbortSignal, isCurrent: () => boolean) => {
    if (!selectedTableId || !isCurrent()) return
    if (auth.user && readInitialPointer({ userId: auth.user.userId, sessionId: '', restaurantId: Number(restaurantId), tableId: Number(selectedTableId), reservedAt, peopleCount })) {
      const params = new URLSearchParams({ reservedAt, peopleCount: String(peopleCount), tableId: selectedTableId })
      navigate(`/restaurants/${restaurantId}/menu?${params}`)
      return
    }
    const reservation = await ecafeApi.reservations.create(restaurantId, {
      tableId: selectedTableId,
      reservedAt,
      peopleCount,
      acceptsLimitedSeating,
      expectedDepositAmount: depositAmount,
    }, signal)
    if (!isCurrent()) return
    const nextParams = new URLSearchParams(searchParams)
    nextParams.set('tableId', selectedTableId)
    nextParams.set('reservationId', String(reservation.id))
    navigate(`/confirmation?${nextParams.toString()}`)
  }

  const handleCreateError = async (error: unknown, signal: AbortSignal, isCurrent: () => boolean) => {
    if (!isCurrent()) return
    if (error instanceof InitialSelectionRecoveryError) {
      setReservationErrorTone('warning')
      setReservationError(i18n.t('ui.reservationCreate.' + error.key))
      return
    }
    if (isDepositAmountChanged(error)) {
      try {
        const currentAvailability = await refreshSelectionAvailability(signal, isCurrent)
        if (!currentAvailability) return
        const currentAmount = currentAvailability.depositAmount
        if (currentAmount !== undefined) {
          setLatestDepositAmount(currentAmount)
          setPendingDepositAmount(currentAmount)
          return
        }
      } catch {
        // Keep the original error when the refreshed quote is unavailable.
      }
    }
    if (!isCurrent()) return
    const tableConflict = isTableReservationConflict(error)
    const cutoffPassed = isReservationArrivalCutoffPassed(error)
    if (cutoffPassed) {
      setSelectedTableId(null)
      setAvailabilityReload((value) => value + 1)
    }
    if (tableConflict && selectedTableId) {
      setUnavailableTableIds((current) => new Set(current).add(selectedTableId))
      setSelectedTableId(null)
    }
    setReservationErrorTone(isCustomerDailyReservationLimit(error) || cutoffPassed ? 'warning' : 'danger')
    setReservationError(getReservationErrorMessage(error))
  }

  const submitReservation = async (confirmedDeposit?: number) => {
    const user = auth.user
    const epoch = auth.scopeRevision.split(':')[0]
    const sessionCurrent = () => Boolean(user && auth.isCurrentSession(user.userId, epoch, RoleIds.Customer, user.restaurantId || ''))
    const routeCurrent = () => window.location.pathname === pathname && window.location.search === search
    if (!selectedTableId || attempt.current || !sessionCurrent() || !routeCurrent()) return
    const controller = new AbortController()
    attempt.current = controller
    const isCurrent = () => attempt.current === controller && !controller.signal.aborted && sessionCurrent() && routeCurrent()

    setReservationError('')
    setReservationErrorTone('danger')
    setIsCreatingReservation(true)

    try {
      const currentAvailability = await refreshSelectionAvailability(controller.signal, isCurrent)
      if (!currentAvailability || !isCurrent()) return
      const currentAmount = currentAvailability.depositAmount
      if (currentAmount === undefined) {
        setPendingDepositAmount(null)
        setLatestDepositAmount(null)
        setReservationError(i18n.t('ui.bookingJourney.quoteUnavailable'))
        return
      }
      setLatestDepositAmount(currentAmount)
      const reviewedAmount = confirmedDeposit ?? displayedDepositAmount
      if (reviewedAmount === undefined || currentAmount !== reviewedAmount) {
        setPendingDepositAmount(currentAmount)
        return
      }
      await createReservation(currentAmount, controller.signal, isCurrent)
      if (isCurrent()) setPendingDepositAmount(null)
    } catch (error) {
      if (isCurrent()) {
        setPendingDepositAmount(null)
        await handleCreateError(error, controller.signal, isCurrent)
      }
    } finally {
      if (attempt.current === controller) {
        setIsCreatingReservation(false)
        attempt.current = null
      }
    }
  }

  const tables = availability?.tables ?? []
  const visibleTables = isLoading || availabilityError || !availability || !isAvailabilityBookable(availability)
    ? []
    : tables
      .filter((table) => table.capacity >= peopleCount)
      .filter((table) => !unavailableTableIds.has(table.id))
  const selectedTable = visibleTables.find((table) => table.id === selectedTableId) ?? null
  const reviewingTable = Boolean(selectedTable) && pendingDepositAmount === null
  const previousTable = visibleTables.find((table) => table.id === searchParams.get('tableId'))
  const reviewedTable = selectedTable ?? previousTable
  const timeEditParams = new URLSearchParams({ reservedAt, peopleCount: String(peopleCount) })
  const limitedSeatingMessage = selectedTable?.mustVacateAt
    ? i18n.t('ui.reservationCreate.limitedUntil', { time: formatTime(selectedTable.mustVacateAt, availability?.restaurantTimeZone) })
    : null

  return (
    <main className="page reservation-page">
      <PageHeader
        eyebrow={i18n.t('ui.pages.customer.table_selection_page.rezervasiya_9cf147')}
        title={i18n.t('ui.pages.customer.table_selection_page.uygun_masa_sec_5dd583')}
      />
      <ReservationStepper activeStep={selectedTable ? 3 : 2} />
      {preselection.error ? <StatusMessage tone="warning" autoHideMs={false} dismissible={false}>{i18n.t('ui.reservationCreate.loadFailed')}<Button type="button" variant="secondary" disabled={preselection.loading || preselection.refreshing} onClick={preselection.refresh}>{i18n.t('ui.preselection.refresh')}</Button></StatusMessage> : null}
      <section className="reservation-booking-summary">
        <header>
          <h2>{i18n.t('ui.pages.customer.reservation_time_page.seciminiz_776ec5')}</h2>
          <Link className="ui-button ui-button-secondary" to={`/restaurants/${restaurantId}/reserve?${timeEditParams}`}>{i18n.t('ui.bookingJourney.changeTime')}</Link>
        </header>
        <ReservationBookingFacts reservedAt={reservedAt} timeZone={availability?.restaurantTimeZone} peopleCount={peopleCount}
          tableName={reviewedTable ? reviewedTable.name || reviewedTable.number : undefined} depositAmount={displayedDepositAmount} />
      </section>
      <div className="reservation-table-toolbar">
        <div>
          <strong>{i18n.t('ui.pages.customer.table_selection_page.uygun_masalar_ff19c4')}</strong>
        </div>
        <div className="reservation-table-legend"><span><i className="available" /> {i18n.t('ui.pages.customer.table_selection_page.bosdur_23162a')}</span><span><i className="capacity" /> {i18n.t('ui.pages.customer.table_selection_page.tutum_1c836d')}</span></div>
      </div>
      {availability && (availability.message || !isAvailabilityBookable(availability)) ? (
        <p className={`reservation-availability-message ${isAvailabilityBookable(availability) ? 'success' : 'warning'}`}>
          {isAvailabilityBookable(availability) ? availability.message : getAvailabilityMessage(availability)}
        </p>
      ) : null}
      {reservationError && !reviewingTable ? <p role="alert" className={`reservation-availability-message ${reservationErrorTone}`}>{reservationError}</p> : null}
      {availabilityError ? <p role="alert" className="reservation-availability-message danger">{i18n.t('ui.pages.customer.table_selection_page.masalarin_veziyyeti_yuklenmedi_sehifen_924e25')}</p> : null}
      {isLoading ? <p role="status">{i18n.t('ui.pages.customer.table_selection_page.masalar_yuklenir_fa9b85')}</p> : null}
      {!isLoading && !availabilityError && visibleTables.length === 0 && (!availability || isAvailabilityBookable(availability)) ? <p role="status">{i18n.t('ui.bookingJourney.noMatchingTables')}</p> : null}
      <section className="choice-grid reservation-table-grid">
        {visibleTables.map((table) => {
          return (
            <article
              className={`choice-card reservation-table-card${reviewedTable?.id === table.id ? ' selected' : ''}`}
              key={table.id}
            >
              <TablePanoramaPhoto src={table.image} name={table.name || table.number} target={panoramaTarget(table.id, i18n.t('ui.tablePanorama.restaurantNumber', { number: restaurantId }), table.name || i18n.t('ui.tablePanorama.tableNumber', { number: table.number }))} />
              <div className="reservation-table-card-top">
                <div className="reservation-table-number"><span>{i18n.t('ui.pages.customer.table_selection_page.masa_058c4c')}</span><strong>{table.name || table.number}</strong></div>
                <CheckCircle2 size={21} />
              </div>
              <div className="reservation-table-card-meta">
                <span><Users size={16} /> {table.capacity} {i18n.t('ui.pages.customer.table_selection_page.neferlik_2dc0b2')}</span>
                <small>{table.mustVacateAt ? `${formatTime(table.mustVacateAt, availability?.restaurantTimeZone)}-dək` : table.status === 'Available' ?i18n.t('ui.pages.customer.table_selection_page.bosdur_23162a') : table.status}</small>
              </div>
              <button type="button" className="reservation-table-card-action" onClick={() => handleTableSelect(table.id)} aria-label={i18n.t('ui.tablePanorama.chooseNamed', { table: table.name || table.number })}>{i18n.t('ui.pages.customer.table_selection_page.sec_6caa06')} <ArrowRight size={17} /></button>
            </article>
          )
        })}
      </section>
      <ReservationPreorderDialog
        isOpen={reviewingTable}
        isSubmitting={isCreatingReservation}
        depositAmount={displayedDepositAmount}
        summary={<><ReservationBookingFacts reservedAt={reservedAt} timeZone={availability?.restaurantTimeZone} peopleCount={peopleCount}
          tableName={selectedTable ? selectedTable.name || selectedTable.number : undefined} depositAmount={displayedDepositAmount} />
          {reservationError && reviewingTable ? <p role="alert" className={`reservation-availability-message ${reservationErrorTone}`}>{reservationError}</p> : null}</>}
        onCancel={() => {
          setSelectedTableId(null)
          setAcceptsLimitedSeating(false)
        }}
        onSkip={() => void submitReservation()}
        onChooseProducts={canChooseProducts ? () => { const params = new URLSearchParams(); params.set('reservedAt', reservedAt); params.set('peopleCount', String(peopleCount)); params.set('tableId', selectedTableId!); navigate(`/restaurants/${restaurantId}/menu?${params}`) } : undefined}
        limitedSeatingMessage={limitedSeatingMessage}
        acceptsLimitedSeating={acceptsLimitedSeating}
        onAcceptLimitedSeating={setAcceptsLimitedSeating}
      />
      <ReservationDepositReviewDialog
        amount={pendingDepositAmount}
        isChanged
        isSubmitting={isCreatingReservation}
        onCancel={() => setPendingDepositAmount(null)}
        onConfirm={() => { if (pendingDepositAmount !== null) void submitReservation(pendingDepositAmount) }}
      />
    </main>
  )
}
