import { i18n } from '../../shared/i18n/i18n'
import { CalendarDays, Plus, RefreshCw, Search, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import type { ReservationResponse } from '../../shared/api/ecafeApi'
import { ecafeApi } from '../../shared/api/ecafeApi'
import { useAuth } from '../../shared/auth/AuthContext'
import type { PaginatedResponse } from '../../shared/api/responseUtils'
import { useKeyedAsyncData } from '../../shared/hooks/useAsyncData'
import { Button, ButtonLink } from '../../shared/ui/Button'
import { PageHeader } from '../../shared/ui/PageHeader'
import { PaginationControls } from '../../shared/ui/PaginationControls'
import { usePaginationMetadata } from '../../shared/ui/usePaginationMetadata'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { isReservationAwaitingPayment } from '../../shared/lib/reservationStatus'
import { CustomerReservationListItem } from './CustomerReservationListItem'
import './my-reservations.css'
import {
  ReservationDateFilter,
} from '../../features/reservations/ReservationDateFilter'

const emptyPage: PaginatedResponse<ReservationResponse> = {
  items: [],
  pageIndex: 1,
  totalPages: 1,
  totalCount: 0,
  hasPreviousPage: false,
  hasNextPage: false,
}
const ReservationDetail = lazy(() => import('./ConfirmationPage').then(module => ({ default: module.CustomerReservationDetail })))
const compactReservationLayout = '(max-width: 900px)'
const pageSizes = [10, 20, 50]

function positiveId(value: string | null) {
  const number = value && /^\d+$/.test(value) ? Number(value) : 0
  return number > 0 && number <= 2147483647 ? number : null
}

export function MyReservationsPage() {
  useTranslation()
  const { user, scopeRevision } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()
  const id = positiveId(searchParams.get('reservationId'))
  const reservationId = id === null ? null : String(id)
  const pageNumber = positiveId(searchParams.get('page')) ?? 1
  const requestedSize = Number(searchParams.get('pageSize'))
  const pageSize = pageSizes.includes(requestedSize) ? requestedSize : pageSizes[0]
  const date = searchParams.get('date') || ''
  const selectedDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : ''
  const restaurantName = (searchParams.get('restaurant') || '').trim().slice(0, 100)
  const listParams = new URLSearchParams(searchParams)
  listParams.delete('reservationId')
  const listSearch = listParams.size ? `?${listParams}` : ''
  const [compact, setCompact] = useState(() => window.matchMedia(compactReservationLayout).matches)
  const detail = useRef<HTMLElement>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [searchInput, setSearchInput] = useState(restaurantName)

  useEffect(() => {
    const media = window.matchMedia(compactReservationLayout)
    const update = () => setCompact(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  const updateList = useCallback((changes: Record<string, string>, replace = true) => {
    setSearchParams(params => {
      const next = new URLSearchParams(params)
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value)
        else next.delete(key)
      }
      return next
    }, { replace })
  }, [setSearchParams])

  useEffect(() => {
    if (!reservationId || !detail.current) return
    const panel = detail.current
    panel.focus({ preventScroll: true })
    if (panel.getBoundingClientRect().top > window.innerHeight - 120) panel.scrollIntoView({ block: 'start' })
  }, [reservationId])

  useEffect(() => {
    const refresh = () => setReloadKey((value) => value + 1)
    window.addEventListener('ecafe:notifications-refresh', refresh)
    return () => window.removeEventListener('ecafe:notifications-refresh', refresh)
  }, [])

  useEffect(() => {
    setSearchInput(current => current.trim() === restaurantName ? current : restaurantName)
  }, [restaurantName])

  useEffect(() => {
    const next = searchInput.trim()
    if (next === restaurantName) return
    const timeoutId = window.setTimeout(() => updateList({ restaurant: next, page: '' }), 300)
    return () => window.clearTimeout(timeoutId)
  }, [searchInput, restaurantName, updateList])

  const query = useMemo(
    () => ({ pageNumber, pageSize, reservedDate: selectedDate, restaurantName }),
    [pageNumber, pageSize, selectedDate, restaurantName],
  )
  const listScope = JSON.stringify([scopeRevision, user?.userId, query])
  const { data, error, hasData, isLoading: listLoading, isRefreshing } = useKeyedAsyncData(
    () => compact && reservationId ? Promise.resolve(emptyPage) : ecafeApi.reservations.listMine(query),
    emptyPage,
    listScope,
    [listScope, reloadKey, compact && Boolean(reservationId)],
  )
  const isLoading = listLoading || (!hasData && !error)
  const paginationScope = JSON.stringify([scopeRevision, user?.userId, pageSize, selectedDate, restaurantName])
  const paginationData = usePaginationMetadata(hasData ? data : null, paginationScope, isLoading)

  useEffect(() => {
    if (!(compact && reservationId) && hasData && !isLoading && !error && data.totalPages > 0 && pageNumber > data.totalPages) {
      updateList({ page: data.totalPages === 1 ? '' : String(data.totalPages) })
    }
  }, [compact, data.totalPages, error, hasData, isLoading, pageNumber, reservationId, updateList])

  const awaitingPaymentCount = data.items.filter((reservation) => isReservationAwaitingPayment(reservation.status)).length

  const hasFilters = Boolean(selectedDate || restaurantName)

  function clearFilters() {
    setSearchInput('')
    updateList({ restaurant: '', date: '', page: '' })
  }

  if (compact && reservationId) {
    return <Navigate replace to={`/confirmation?reservationId=${reservationId}`} state={{ reservationListSearch: listSearch }} />
  }

  return (
    <main className="page reservations-page my-reservations-page">
      <PageHeader
        title={i18n.t('ui.pages.customer.my_reservations_page.rezervasiyalarim_52105e')}
        action={<ButtonLink to="/" variant="secondary"><Plus size={17} aria-hidden="true" />{i18n.t('ui.myReservations.new')}</ButtonLink>}
      />

      <div className="my-reservations-tools">
      <section className="reservation-list-toolbar" aria-label={i18n.t('ui.pages.customer.my_reservations_page.rezervasiya_filterleri_4fafc3')}>
        <div className="reservation-name-filter">
          <label htmlFor="my-reservations-restaurant-name">{i18n.t('ui.pages.customer.my_reservations_page.restoran_adi_f96b27')}</label>
          <div className="reservation-name-filter-control">
            <Search aria-hidden="true" size={18} />
            <input
              autoComplete="off"
              id="my-reservations-restaurant-name"
              maxLength={100}
              onChange={event => setSearchInput(event.target.value)}
              placeholder={i18n.t('ui.pages.customer.my_reservations_page.restoran_axtar_d0fa67')}
              type="search"
              value={searchInput}
            />
            {searchInput ? (
              <button
                aria-label={i18n.t('ui.pages.customer.my_reservations_page.restoran_axtarisini_temizle_279685')}
                onClick={() => {
                  setSearchInput('')
                  updateList({ restaurant: '', page: '' })
                }}
                title={i18n.t('ui.pages.customer.my_reservations_page.axtarisi_temizle_73be64')}
                type="button"
              >
                <X size={18} />
              </button>
            ) : null}
          </div>
        </div>
        <ReservationDateFilter value={selectedDate} onChange={value => updateList({ date: value, page: '' })} />
      </section>

      <div className="my-reservations-results">
        <div>
          <strong>{hasData ? i18n.t('ui.count.reservations', { count: data.totalCount }) : '\u2014'}</strong>
          {awaitingPaymentCount > 0 ? <span className="my-reservations-payment-count">{i18n.t('ui.myReservations.pendingOnPage', { count: awaitingPaymentCount })}</span> : null}
        </div>
        <div className="my-reservations-result-actions">
          {hasFilters ? <button type="button" className="my-reservations-clear" onClick={clearFilters}><X size={14} aria-hidden="true" />{i18n.t('ui.pages.customer.my_reservations_page.filtrleri_temizle_dea7b6')}</button> : null}
          <button className="my-reservations-refresh" type="button" title={i18n.t('ui.myReservations.refresh')} aria-label={i18n.t('ui.myReservations.refresh')} disabled={isLoading || isRefreshing} onClick={() => setReloadKey(value => value + 1)}><RefreshCw size={17} className={isRefreshing ? 'is-refreshing' : ''} aria-hidden="true" /></button>
        </div>
      </div>
      </div>
      {error ? <StatusMessage tone="danger" autoHideMs={false}>{error}</StatusMessage> : null}
      {isLoading ? <div className="my-reservations-loading" role="status" aria-label={i18n.t('ui.pages.customer.my_reservations_page.rezervasiyalar_yuklenir_248f13')}><div aria-hidden="true" /><div aria-hidden="true" /><div aria-hidden="true" /></div> : null}

      {!isLoading && (!error || hasData) && data.items.length === 0 ? (
        <section className="reservation-empty-state">
          <CalendarDays size={28} />
          <h2>{hasFilters ?i18n.t('ui.pages.customer.my_reservations_page.axtarisa_uygun_rezervasiya_yoxdur_3c617c') :i18n.t('ui.pages.customer.my_reservations_page.hele_rezervasiyaniz_yoxdur_a42fd2')}</h2>
          <p>{hasFilters ?i18n.t('ui.pages.customer.my_reservations_page.restoran_adini_ve_ya_tarixi_deyiserek__0b9915') :i18n.t('ui.pages.customer.my_reservations_page.restoran_secerek_uygun_masa_ucun_rezer_d11701')}</p>
          {hasFilters ? <Button onClick={clearFilters} variant="secondary">{i18n.t('ui.pages.customer.my_reservations_page.filtrleri_temizle_dea7b6')}</Button> : <ButtonLink to="/">{i18n.t('ui.pages.customer.my_reservations_page.restoranlara_bax_ecbcc4')}</ButtonLink>}
        </section>
      ) : null}

      <div className={reservationId ? 'my-reservation-workspace has-detail' : 'my-reservation-workspace'}>
      <ul className="customer-reservation-list" aria-busy={isLoading || isRefreshing} aria-label={i18n.t('ui.pages.customer.my_reservations_page.rezervasiya_siyahisi_0ae0f1')}>
        {data.items.map(reservation => {
          const next = new URLSearchParams(listParams)
          next.set('reservationId', String(reservation.id))
          return <CustomerReservationListItem key={reservation.id} reservation={reservation}
            to={compact ? `/confirmation?reservationId=${reservation.id}` : `/reservations?${next}`}
            returnSearch={compact ? listSearch : undefined} selected={String(reservation.id) === reservationId} />
        })}
      </ul>
      {reservationId ? <section className="my-reservation-selected" tabIndex={-1} ref={detail}
        aria-label={i18n.t('ui.myReservations.detailsFor', { id: reservationId })}>
        <Suspense fallback={<p role="status">{i18n.t('ui.pages.customer.confirmation_page.rezervasiya_detallari_yuklenir_7d166f')}</p>}>
          <ReservationDetail key={`${scopeRevision}:${reservationId}`} reservationId={reservationId} embedded />
        </Suspense>
      </section> : null}
      {paginationData ? (
        <PaginationControls
          ariaLabel={i18n.t('ui.pages.customer.my_reservations_page.rezervasiyalarim_sehifelemesi_cffce8')}
          hasNextPage={paginationData.hasNextPage}
          hasPreviousPage={paginationData.hasPreviousPage}
          pageIndex={paginationData.pageIndex}
          pageSize={pageSize}
          pageSizeOptions={pageSizes}
          busy={isLoading || isRefreshing}
          totalCount={paginationData.totalCount}
          totalPages={paginationData.totalPages}
          onPageChange={nextPage => updateList({ page: nextPage === 1 ? '' : String(nextPage) }, false)}
          onPageSizeChange={nextPageSize => updateList({ pageSize: nextPageSize === pageSizes[0] ? '' : String(nextPageSize), page: '' })}
        />
      ) : null}
      </div>
    </main>
  )
}
