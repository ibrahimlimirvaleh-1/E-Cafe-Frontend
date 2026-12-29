import { i18n } from '../../shared/i18n/i18n'
import { ArrowLeft, ArrowRight, BookOpen, Users } from 'lucide-react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ReservationDepositReviewDialog } from '../../features/menu/ReservationDepositReviewDialog'
import { ReservationProductDialog } from '../../features/reservationCreation/ReservationProductDialog'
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
import { parseSeatingDeadline } from '../../features/menu/reservationLocalTime'
import { ecafeApi, type TableAvailabilityResponse } from '../../shared/api/ecafeApi'
import type { Table } from '../../entities/types'
import { useAsyncData } from '../../shared/hooks/useAsyncData'
import { PageHeader } from '../../shared/ui/PageHeader'
import { Button } from '../../shared/ui/Button'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { getCurrentLanguage } from '../../shared/i18n/i18n'
import { getIntlLocale } from '../../shared/i18n/language'
import { useAuth } from '../../shared/auth/AuthContext'
import { RoleIds } from '../../shared/auth/authz'
import { useBookingPreselection } from '../../features/preselection/useBookingPreselection'
import { initialSelectionKey, readInitialPointer } from '../../features/reservationCreation/initialSelectionIntent'
import { InitialSelectionRecoveryError } from '../../features/reservationCreation/InitialSelectionRecoveryError'
import { usePublicPanoramas } from '../../features/tablePanorama/usePublicPanoramas'
import { TablePanoramaEntry } from '../../features/tablePanorama/TablePanoramaEntry'
import { BookingFloorPlan } from '../../features/floorPlan/BookingFloorPlan'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import './reservation-booking.css'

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
  const { restaurantId = '' } = useParams()
  const { pathname, search, state: navigationState } = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const reservedAt = searchParams.get('reservedAt') || ''
  const selectedTableId = searchParams.get('reviewTable')
  const productsRequested = searchParams.get('products') === '1'
  const parsedPeopleCount = Number(searchParams.get('peopleCount') || '1')
  const peopleCount = Number.isFinite(parsedPeopleCount) && parsedPeopleCount > 0 ? parsedPeopleCount : 1
  const auth = useAuth()
  const recoveryUserId = auth.isAuthReady && auth.isProfileVerified && auth.user?.roleId === RoleIds.Customer ? auth.user.userId : null
  const recoveryScope = useMemo(() => recoveryUserId && selectedTableId
    ? { userId: recoveryUserId, sessionId: '', restaurantId: Number(restaurantId), tableId: Number(selectedTableId), reservedAt, peopleCount }
    : null, [peopleCount, recoveryUserId, reservedAt, restaurantId, selectedTableId])
  const [pendingScope, setPendingScope] = useState<typeof recoveryScope>(null)
  const hasPendingBooking = recoveryScope !== null && pendingScope === recoveryScope
  useEffect(() => {
    if (!recoveryScope) return
    const scope = recoveryScope
    function refreshPendingBooking() {
      try {
        setPendingScope(readInitialPointer(scope) ? scope : null)
      } catch {
        setPendingScope(null)
      }
    }
    function onStorage(event: StorageEvent) {
      if (event.key === initialSelectionKey(scope) || event.key === null) refreshPendingBooking()
    }
    refreshPendingBooking()
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [recoveryScope, search])
  const attempt = useRef<AbortController | null>(null)
  const panoramaTarget = usePublicPanoramas(restaurantId, Boolean(reservedAt))
  const preselection = useBookingPreselection(restaurantId)
  const { canChooseProducts } = preselection
  const [pendingAction, setPendingAction] = useState<'reserve' | 'products' | null>(null)
  const isBookingBusy = pendingAction !== null
  const [latestDepositAmount, setLatestDepositAmount] = useState<number | null>(null)
  const [pendingDepositAmount, setPendingDepositAmount] = useState<number | null>(null)
  const [acceptedDeadline, setAcceptedDeadline] = useState<number | null>(null)
  const [latestSeating, setLatestSeating] = useState<{ tableId: string; time: string | null; timeZone?: string } | null>(null)
  const [reservationError, setReservationError] = useState('')
  const [reservationErrorTone, setReservationErrorTone] = useState<'danger' | 'warning'>('danger')
  const [unavailableTableIds, setUnavailableTableIds] = useState<Set<string>>(new Set())
  const [availabilityReload, setAvailabilityReload] = useState(0)
  const reviewTitle = useRef<HTMLHeadingElement>(null)
  const tablesTitle = useRef<HTMLHeadingElement>(null)
  const tablesPanel = useRef<HTMLElement>(null)
  const focusedTable = useRef<string | null>(null)
  useLayoutEffect(() => {
    setPendingAction(null)
    return () => {
      attempt.current?.abort()
      attempt.current = null
    }
  }, [search])
  useLayoutEffect(() => {
    setPendingDepositAmount(null)
    setAcceptedDeadline(null)
    setLatestSeating(previous => previous && parseSeatingDeadline(previous.time) !== undefined ? previous : null)
  }, [selectedTableId])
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
  const visibleTables = isLoading || availabilityError || !availability || !isAvailabilityBookable(availability)
    ? []
    : availability.tables.filter((table) => table.capacity >= peopleCount && !unavailableTableIds.has(table.id))
  const selectedTable = visibleTables.find((table) => table.id === selectedTableId) ?? null
  function seatingFor(table: Table | null) {
    return table && latestSeating?.tableId === table.id
      ? latestSeating
      : { time: table?.mustVacateAt ?? null, timeZone: availability?.restaurantTimeZone }
  }
  const reviewedSeating = seatingFor(selectedTable)
  const reviewedDeadline = parseSeatingDeadline(reviewedSeating.time)
  const acceptsLimitedSeating = typeof reviewedDeadline === 'number' && acceptedDeadline === reviewedDeadline
  const seatingReviewed = reviewedDeadline === null || acceptsLimitedSeating
  const reviewingTable = Boolean(selectedTable)
  const showingProducts = reviewingTable && productsRequested && (canChooseProducts || navigationState?.fromBookingProductDialog === true)
  const previousProductTable = useRef<string | null>(null)
  useEffect(() => {
    if (showingProducts) {
      previousProductTable.current = selectedTableId
    } else if (previousProductTable.current && previousProductTable.current === selectedTableId) {
      previousProductTable.current = null
      document.getElementById('reservation-choose-products')?.focus({ preventScroll: true })
    } else {
      previousProductTable.current = null
    }
  }, [selectedTableId, showingProducts])
  useEffect(() => {
    if (reviewingTable && selectedTableId) {
      focusedTable.current = selectedTableId
      reviewTitle.current?.focus()
    } else if (!selectedTableId && focusedTable.current) {
      const lastTable = focusedTable.current
      focusedTable.current = null
      const action = Array.from(tablesPanel.current?.querySelectorAll<HTMLButtonElement>('.reservation-table-card-action') ?? [])
        .find((button) => button.dataset.tableId === lastTable)
      const focusTarget = action ?? tablesTitle.current
      focusTarget?.focus()
    }
  }, [reviewingTable, selectedTableId])

  function clearReview(useBack = false) {
    if (useBack && navigationState?.fromTableSelection === true) {
      navigate(-1)
      return
    }
    const params = new URLSearchParams(searchParams)
    params.delete('reviewTable')
    params.delete('products')
    setSearchParams(params, { replace: true, state: { restaurantName: navigationState?.restaurantName } })
  }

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

  const handleTableSelect = (tableId: string, checked?: TableAvailabilityResponse) => {
    const quote = checked ?? availability
    if (!quote || !isAvailabilityBookable(quote) || isBookingBusy) return false
    if ((checked ? checked.depositAmount : displayedDepositAmount) === undefined) {
      setReservationError(i18n.t('ui.bookingJourney.quoteUnavailable'))
      return false
    }
    if (checked) {
      const currentTable = checked.tables.find(table => table.id === tableId)
      if (!currentTable || unavailableTableIds.has(tableId) || window.location.pathname !== pathname || window.location.search !== search) return false
      setLatestDepositAmount(checked.depositAmount ?? null)
      setLatestSeating({ tableId, time: currentTable.mustVacateAt ?? null, timeZone: checked.restaurantTimeZone })
    }
    setReservationError('')
    setReservationErrorTone('danger')
    preselection.refresh()
    const params = new URLSearchParams(searchParams)
    params.set('reviewTable', tableId)
    params.delete('products')
    setSearchParams(params, { state: { restaurantName: navigationState?.restaurantName, fromTableSelection: true } })
    return true
  }

  const refreshSelectionAvailability = async (signal: AbortSignal, isCurrent: () => boolean, recoverPending = false) => {
    const current = await ecafeApi.tables.checkAvailability(restaurantId, reservedAt, signal)
    if (!isCurrent() || (recoverPending && resumePendingProductSelection())) return null
    const table = current.tables.find(item => item.id === selectedTableId && item.status === 'Available' && item.capacity >= peopleCount)
    const bookable = isAvailabilityBookable(current)
    if (!bookable || !table) {
      clearReview()
      setLatestSeating(null)
      setPendingDepositAmount(null)
      setLatestDepositAmount(null)
      setAvailabilityReload((value) => value + 1)
      setReservationErrorTone('warning')
      setReservationError(bookable ? i18n.t('ui.reservationCreate.invalidBooking') : getAvailabilityMessage(current))
      return null
    }
    const time = table.mustVacateAt ?? null
    const deadline = parseSeatingDeadline(time)
    setLatestSeating({ tableId: table.id, time, timeZone: current.restaurantTimeZone })
    if (deadline === undefined || deadline !== reviewedDeadline) {
      setAcceptedDeadline(null)
      setPendingDepositAmount(null)
      setReservationErrorTone('warning')
      const key = deadline === undefined ? 'ui.reservationCreate.invalidBooking'
        : deadline === null ? 'ui.bookingJourney.seatingUnrestricted' : 'ui.bookingJourney.seatingChanged'
      setReservationError(i18n.t(key))
      return null
    }
    return current
  }

  function resumePendingProductSelection() {
    if (!recoveryScope || !selectedTableId) return false
    const requestId = readInitialPointer(recoveryScope)
    if (!requestId) return false
    const params = new URLSearchParams({ reservedAt, peopleCount: String(peopleCount), tableId: selectedTableId, recover: '1' })
    navigate(`/restaurants/${restaurantId}/menu?${params}`, { state: { initialSelectionRequestId: requestId } })
    return true
  }

  const createReservation = async (depositAmount: number, signal: AbortSignal, isCurrent: () => boolean) => {
    if (!selectedTableId || !isCurrent() || resumePendingProductSelection()) return
    const reservation = await ecafeApi.reservations.create(restaurantId, {
      tableId: selectedTableId,
      reservedAt,
      peopleCount,
      acceptsLimitedSeating,
      expectedDepositAmount: depositAmount,
    }, signal)
    if (!isCurrent()) return
    const nextParams = new URLSearchParams(searchParams)
    nextParams.delete('reviewTable')
    nextParams.delete('products')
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
      setAvailabilityReload((value) => value + 1)
    }
    if (tableConflict && selectedTableId) {
      setUnavailableTableIds((current) => new Set(current).add(selectedTableId))
    }
    if (cutoffPassed || tableConflict) {
      setLatestSeating(null)
      clearReview()
    }
    setReservationErrorTone(isCustomerDailyReservationLimit(error) || cutoffPassed ? 'warning' : 'danger')
    setReservationError(getReservationErrorMessage(error))
  }

  const submitReservation = async (action: 'reserve' | 'products', confirmedDeposit?: number) => {
    const user = auth.user
    const epoch = auth.scopeRevision.split(':')[0]
    const sessionCurrent = () => Boolean(user && auth.isCurrentSession(user.userId, epoch, RoleIds.Customer, user.restaurantId || ''))
    const routeCurrent = () => window.location.pathname === pathname && window.location.search === search
    if (!selectedTableId || (action === 'products' && !canChooseProducts) || attempt.current || !sessionCurrent() || !routeCurrent()) return
    const controller = new AbortController()
    attempt.current = controller
    const isCurrent = () => attempt.current === controller && !controller.signal.aborted && sessionCurrent() && routeCurrent()

    setReservationError('')
    setReservationErrorTone('danger')
    setPendingAction(action)

    try {
      if (action === 'reserve' && resumePendingProductSelection()) return
      if (!selectedTable || !seatingReviewed) return
      const currentAvailability = await refreshSelectionAvailability(controller.signal, isCurrent, action === 'reserve')
      if (!currentAvailability || !isCurrent()) return
      const currentAmount = currentAvailability.depositAmount
      if (currentAmount === undefined) {
        setPendingDepositAmount(null)
        setLatestDepositAmount(null)
        setReservationError(i18n.t('ui.bookingJourney.quoteUnavailable'))
        return
      }
      if (action === 'products') {
        const nextParams = new URLSearchParams(searchParams)
        nextParams.set('products', '1')
        setSearchParams(nextParams, { state: { ...navigationState, fromBookingProductDialog: true } })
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
        setPendingAction(null)
        attempt.current = null
      }
    }
  }

  const previousTable = visibleTables.find((table) => table.id === searchParams.get('tableId'))
  const timeEditParams = new URLSearchParams({ reservedAt, peopleCount: String(peopleCount) })
  const limitedSeatingMessage = typeof reviewedDeadline === 'number'
    ? i18n.t('ui.reservationCreate.limitedUntil', { time: formatTime(reviewedSeating.time, reviewedSeating.timeZone) })
    : null
  const actionsDisabled = isBookingBusy || displayedDepositAmount === undefined || !seatingReviewed
  function closeProducts() {
    if (navigationState?.fromBookingProductDialog === true) {
      navigate(-1)
      return
    }
    const params = new URLSearchParams(searchParams)
    params.delete('products')
    setSearchParams(params, { replace: true, state: navigationState })
  }

  return (
    <main className="page reservation-page reservation-booking-page">
      <Link className="reservation-booking-back" to={`/restaurants/${restaurantId}`}><ArrowLeft size={16} aria-hidden="true" />{i18n.t('ui.pages.customer.reservation_time_page.restoran_profiline_qayit_7f2a2c')}</Link>
      <PageHeader
        description={typeof navigationState?.restaurantName === 'string' ? navigationState.restaurantName : undefined}
        title={i18n.t('ui.pages.customer.table_selection_page.rezervasiya_9cf147')}
      />
      <ReservationStepper activeStep={selectedTable ? 3 : 2} />
      {preselection.error ? <StatusMessage tone="warning" autoHideMs={false} dismissible={false}>{i18n.t('ui.reservationCreate.loadFailed')}<Button type="button" variant="secondary" disabled={preselection.loading || preselection.refreshing} onClick={preselection.refresh}>{i18n.t('ui.preselection.refresh')}</Button></StatusMessage> : null}
      {!selectedTable && hasPendingBooking ? <StatusMessage tone="warning" autoHideMs={false} dismissible={false}>
        <p>{i18n.t('ui.reservationCreate.unknown')}</p>
        <Button type="button" variant="secondary" disabled={isBookingBusy} onClick={() => void submitReservation('reserve')}>{i18n.t('ui.reservationCreate.check')}</Button>
      </StatusMessage> : null}
      {selectedTable ? <section className="reservation-booking-summary reservation-booking-review" aria-labelledby="reservation-review-title" aria-busy={isBookingBusy}>
        <header>
          <h2 id="reservation-review-title" ref={reviewTitle} tabIndex={-1}>{i18n.t('ui.bookingJourney.reviewBooking')}</h2>
          <Button type="button" variant="ghost" disabled={isBookingBusy} onClick={() => { setReservationError(''); clearReview(true) }}>{i18n.t('ui.bookingJourney.changeTable')}</Button>
        </header>
        <ReservationBookingFacts reservedAt={reservedAt} timeZone={availability?.restaurantTimeZone} peopleCount={peopleCount}
          tableName={selectedTable.name || selectedTable.number} depositAmount={displayedDepositAmount} />
        {reservationError ? <p role="alert" className={`reservation-availability-message ${reservationErrorTone}`}>{reservationError}</p> : null}
        {limitedSeatingMessage ? <label className="reservation-limited-seating-confirmation">
          <input type="checkbox" checked={acceptsLimitedSeating} disabled={isBookingBusy} onChange={event => setAcceptedDeadline(event.target.checked ? reviewedDeadline ?? null : null)} />
          <span>{limitedSeatingMessage}</span>
        </label> : null}
        {canChooseProducts && !hasPendingBooking ? <div className="reservation-review-products">
          <Button id="reservation-choose-products" type="button" variant="secondary" aria-haspopup="dialog" disabled={actionsDisabled} onClick={() => void submitReservation('products')}><BookOpen size={17} aria-hidden="true" />{i18n.t('ui.reservationCreate.chooseProducts')}</Button>
          <span>{i18n.t('ui.reservationCreate.optional')}</span>
        </div> : null}
        {displayedDepositAmount !== undefined && displayedDepositAmount > 0 ? <p className="reservation-review-notice">{i18n.t('ui.features.menu.reservation_preorder_dialog.restoran_odenis_melumatlarini_gonderdi_825dd8')}</p> : null}
        <Button className="reservation-review-submit" type="button" disabled={hasPendingBooking ? isBookingBusy : actionsDisabled} onClick={() => void submitReservation('reserve')}>
          {i18n.t(hasPendingBooking ? 'ui.reservationCreate.check' : pendingAction === 'reserve' ? 'ui.features.menu.reservation_preorder_dialog.rezervasiya_yaradilir_b4b84c' : 'ui.preselection.reserveAction')}
        </Button>
      </section> : <>
      <section className="reservation-booking-summary">
        <header>
          <h2>{i18n.t('ui.pages.customer.reservation_time_page.seciminiz_776ec5')}</h2>
          <Link className="ui-button ui-button-ghost" aria-label={i18n.t('ui.bookingJourney.changeTime')} to={`/restaurants/${restaurantId}/reserve?${timeEditParams}`}>{i18n.t('ui.bookingJourney.changeSelectionShort')}</Link>
        </header>
        <ReservationBookingFacts reservedAt={reservedAt} timeZone={availability?.restaurantTimeZone} peopleCount={peopleCount}
          depositAmount={displayedDepositAmount} />
      </section>
      <section className="reservation-table-select-panel" ref={tablesPanel} aria-labelledby="reservation-tables-title" aria-busy={isLoading}>
      <div className="reservation-table-plan-heading">
        <h2 id="reservation-tables-title" ref={tablesTitle} tabIndex={-1}>{i18n.t('ui.pages.customer.table_selection_page.uygun_masalar_ff19c4')}</h2>
        <BookingFloorPlan restaurantId={restaurantId}
          restaurantName={typeof navigationState?.restaurantName === 'string' && navigationState.restaurantName.trim()
            ? navigationState.restaurantName : i18n.t('ui.tablePanorama.restaurantNumber', { number: restaurantId })}
          dateTime={formatReservationDateTime(reservedAt, availability?.restaurantTimeZone)}
          peopleCount={peopleCount} availability={isLoading || availabilityError ? null : availability}
          unavailableTableIds={unavailableTableIds}
          panoramaTarget={panoramaTarget}
          recheck={signal => ecafeApi.tables.checkAvailability(restaurantId, reservedAt, signal)}
          select={handleTableSelect} />
      </div>
      {availability && (availability.message || !isAvailabilityBookable(availability)) ? (
        <p className={`reservation-availability-message ${isAvailabilityBookable(availability) ? 'success' : 'warning'}`}>
          {isAvailabilityBookable(availability) ? availability.message : getAvailabilityMessage(availability)}
        </p>
      ) : null}
      {reservationError ? <p role="alert" className={`reservation-availability-message ${reservationErrorTone}`}>{reservationError}</p> : null}
      {availabilityError ? <p role="alert" className="reservation-availability-message danger">{i18n.t('ui.pages.customer.table_selection_page.masalarin_veziyyeti_yuklenmedi_sehifen_924e25')}</p> : null}
      {isLoading ? <p role="status">{i18n.t('ui.pages.customer.table_selection_page.masalar_yuklenir_fa9b85')}</p> : null}
      {!isLoading && !availabilityError && visibleTables.length === 0 && (!availability || isAvailabilityBookable(availability)) ? <p role="status">{i18n.t('ui.bookingJourney.noMatchingTables')}</p> : null}
      <div className="reservation-table-grid">
        {visibleTables.map((table) => {
          const seating = seatingFor(table)
          return (
            <article
              className={`reservation-table-card${previousTable?.id === table.id ? ' selected' : ''}`}
              key={table.id}
            >
              <div className="reservation-table-card-info">
                {table.image ? <img key={table.image} className="reservation-table-thumbnail" src={table.image} alt="" loading="lazy" onError={event => { event.currentTarget.hidden = true }} /> : null}
                <div>
                  <h3>{table.name || i18n.t('ui.tablePanorama.tableNumber', { number: table.number })}</h3>
                  <span><Users size={15} aria-hidden="true" />{table.capacity} {i18n.t('ui.pages.customer.table_selection_page.neferlik_2dc0b2')}</span>
                </div>
                <small>{typeof parseSeatingDeadline(seating.time) === 'number' ? i18n.t('ui.bookingJourney.availableUntil', { time: formatTime(seating.time, seating.timeZone) }) : table.status === 'Available' ? i18n.t('ui.pages.customer.table_selection_page.bosdur_23162a') : table.status}</small>
              </div>
              <div className="reservation-table-card-actions">
                <TablePanoramaEntry target={panoramaTarget(table.id, i18n.t('ui.tablePanorama.restaurantNumber', { number: restaurantId }), table.name || i18n.t('ui.tablePanorama.tableNumber', { number: table.number }))} />
                <Button type="button" variant="secondary" className="reservation-table-card-action" data-table-id={table.id} onClick={() => handleTableSelect(table.id)} aria-label={i18n.t('ui.tablePanorama.chooseNamed', { table: table.name || table.number })}>{i18n.t('ui.pages.customer.table_selection_page.sec_6caa06')} <ArrowRight size={16} aria-hidden="true" /></Button>
              </div>
            </article>
          )
        })}
      </div>
      </section>
      </>}
      {showingProducts && selectedTable ? <ReservationProductDialog tableId={selectedTable.id} onClose={closeProducts} /> : null}
      <ReservationDepositReviewDialog
        amount={pendingDepositAmount}
        isChanged
        isSubmitting={isBookingBusy}
        onCancel={() => setPendingDepositAmount(null)}
        onConfirm={() => { if (pendingDepositAmount !== null) void submitReservation('reserve', pendingDepositAmount) }}
      />
    </main>
  )
}
