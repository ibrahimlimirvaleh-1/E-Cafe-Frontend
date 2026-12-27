import { i18n } from '../../shared/i18n/i18n'
import { CalendarClock, Clock, Table2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ReservationStepper } from '../../features/menu/ReservationStepper'
import { buildReservationInstant, createReservationTimeFormatter, getReservationLocalTime, nextReservationLocalHour, readReservationInstant } from '../../features/menu/reservationLocalTime'
import { getAvailabilityMessage, isAvailabilityBookable } from '../../features/menu/reservationAvailability'
import { ecafeApi, type TableAvailabilityResponse } from '../../shared/api/ecafeApi'
import type { Restaurant } from '../../entities/types'
import { useKeyedAsyncData } from '../../shared/hooks/useAsyncData'
import { getReservationDayHours } from '../../shared/lib/workingHours'
import { Button } from '../../shared/ui/Button'
import { LocalizedDateInput } from '../../shared/ui/LocalizedDateInput'
import { PageHeader } from '../../shared/ui/PageHeader'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { useBookingPreselection } from '../../features/preselection/useBookingPreselection'

const hourOptions = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'))
const minuteOptions = Array.from({ length: 60 }, (_, minute) => String(minute).padStart(2, '0'))

export function ReservationTimePage() {
  const { restaurantId = '' } = useParams()
  const { t, i18n: translation } = useTranslation()
  const [reload, setReload] = useState(0)
  const { data: restaurant, error } = useKeyedAsyncData<Restaurant | null>(
    signal => ecafeApi.restaurants.detailStrict(restaurantId, signal), null, restaurantId, [translation.resolvedLanguage, reload],
  )
  const timeZone = restaurant?.timeZone || undefined
  const formatter = useMemo(() => {
    try { return createReservationTimeFormatter(timeZone) }
    catch (error) { if (error instanceof RangeError) return null; throw error }
  }, [timeZone])
  if (!restaurant || !formatter) {
    const failed = error || !formatter
    return <main className="page reservation-page">
      <PageHeader title={t('ui.pages.customer.reservation_time_page.gelis_vaxtini_sec_60412f')} />
      <ReservationStepper activeStep={1} />
      {failed ? <StatusMessage tone="danger" autoHideMs={false} dismissible={false}>
        {t('ui.profileRead.failed')} <Button type="button" variant="secondary" onClick={() => setReload(value => value + 1)}>{t('ui.preselection.refresh')}</Button>
      </StatusMessage> : <p role="status">{t('ui.catalogFilters.loading')}</p>}
    </main>
  }
  return <ReservationTime key={JSON.stringify([restaurantId, timeZone])} restaurant={restaurant} formatter={formatter} />
}

function ReservationTime({ restaurant, formatter }: { restaurant: Restaurant; formatter: Intl.DateTimeFormat }) {
  useTranslation()
  const restaurantId = restaurant.id
  const preselection = useBookingPreselection(restaurantId)
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const defaults = useMemo(() => nextReservationLocalHour(formatter, Date.now()), [formatter])
  const today = getReservationLocalTime(formatter, Date.now()).date
  const urlInstant = searchParams.get('reservedAt')
  const originalInstant = readReservationInstant(urlInstant)
  const preferredInstant = Number.isFinite(originalInstant) ? urlInstant : defaults.instant
  const restored = Number.isFinite(originalInstant) ? getReservationLocalTime(formatter, originalInstant) : null
  const dateFromCatalog = restored?.date ?? searchParams.get('reservationDate')
  const initialDate = dateFromCatalog && /^\d{4}-\d{2}-\d{2}$/.test(dateFromCatalog) && dateFromCatalog >= today
    ? dateFromCatalog
    : defaults.date
  const [date, setDate] = useState(initialDate)
  const [time, setTime] = useState(restored?.date === initialDate ? restored.time : defaults.time)
  const [peopleCount, setPeopleCount] = useState(() => {
    const count = Number(searchParams.get('peopleCount'))
    return Number.isInteger(count) && count >= 1 && count <= 100 ? String(count) : '2'
  })
  const [availability, setAvailability] = useState<TableAvailabilityResponse | null>(null)
  const [error, setError] = useState('')
  const [isChecking, setIsChecking] = useState(false)
  const selectionVersion = useRef(0)
  useEffect(() => () => { selectionVersion.current++ }, [])
  const reservedAt = buildReservationInstant(formatter, date, time, preferredInstant)
  const dayHours = restaurant.workingHours.length ? getReservationDayHours(restaurant.workingHours, date, time) : null
  const [hours, minutes] = time.split(':')

  function changeSelection(nextDate: string, nextTime: string, nextPeople = peopleCount) {
    selectionVersion.current++
    setIsChecking(false)
    setDate(nextDate)
    setTime(nextTime)
    setPeopleCount(nextPeople)
    setAvailability(null)
    setError('')
    const nextInstant = buildReservationInstant(formatter, nextDate, nextTime, preferredInstant)
    if (nextInstant && Number.isInteger(Number(nextPeople)) && Number(nextPeople) >= 1 && Number(nextPeople) <= 100) {
      setSearchParams({ reservedAt: nextInstant, peopleCount: nextPeople }, { replace: true })
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!reservedAt || date < today) return
    const requestVersion = ++selectionVersion.current
    setError('')
    setAvailability(null)
    setIsChecking(true)

    try {
      const result = await ecafeApi.tables.checkAvailability(restaurantId, reservedAt)
      if (selectionVersion.current !== requestVersion) return
      setAvailability(result)

      if (isAvailabilityBookable(result)) {
        const params = new URLSearchParams({
          reservedAt: result.reservedAt || reservedAt,
          availableCount: String(result.availableCount),
          peopleCount,
        })
        navigate(`/restaurants/${restaurantId}/tables?${params.toString()}`)
      }
    } catch (apiError) {
      if (selectionVersion.current !== requestVersion) return
      setError(apiError instanceof Error ? apiError.message : 'Boş masa yoxlanıla bilmədi.')
    } finally {
      if (selectionVersion.current === requestVersion) setIsChecking(false)
    }
  }

  return (
    <main className="page reservation-page">
      <PageHeader
        eyebrow={restaurant?.name || i18n.t('ui.pages.customer.reservation_time_page.rezervasiya_9cf147')}
        title={i18n.t('ui.pages.customer.reservation_time_page.gelis_vaxtini_sec_60412f')}
      />
      <ReservationStepper activeStep={1} />
      {preselection.error ? <StatusMessage tone="warning" autoHideMs={false} dismissible={false}>{i18n.t('ui.reservationCreate.loadFailed')}<Button type="button" variant="secondary" disabled={preselection.loading || preselection.refreshing} onClick={preselection.refresh}>{i18n.t('ui.preselection.refresh')}</Button></StatusMessage> : null}

      <section className="reservation-time-panel">
        <div className="reservation-panel-heading">
          <div className="reservation-panel-icon">
            <CalendarClock size={22} />
          </div>
          <div>
            <h2>{i18n.t('ui.pages.customer.reservation_time_page.rezervasiya_detallarini_daxil_edin_a55bcd')}</h2>
          </div>
        </div>

        <form className="reservation-time-form" onSubmit={handleSubmit}>
          <label className="reservation-field">
            <span>{i18n.t('ui.pages.customer.reservation_time_page.tarix_2dc57a')}</span>
            <LocalizedDateInput min={today} onChange={(event) => changeSelection(event.target.value, time)} value={date} />
          </label>
          <label className="reservation-field">
            <span>{i18n.t('ui.pages.customer.reservation_time_page.gelis_saati_a2cc3f')}</span>
            <div className="reservation-time-input" role="group" aria-label={i18n.t('ui.pages.customer.reservation_time_page.gelis_saati_a2cc3f')}>
              <select aria-label={i18n.t('ui.pages.customer.reservation_time_page.saat_6bc5a9')} onChange={(event) => changeSelection(date, `${event.target.value}:${minutes}`)} value={hours}>
                {hourOptions.map((hour) => <option key={hour} value={hour}>{hour}</option>)}
              </select>
              <b>:</b>
              <select aria-label={i18n.t('ui.pages.customer.reservation_time_page.deqiqe_349901')} onChange={(event) => changeSelection(date, `${hours}:${event.target.value}`)} value={minutes}>
                {minuteOptions.map((minute) => <option key={minute} value={minute}>{minute}</option>)}
              </select>
            </div>
          </label>
          <label className="reservation-field">
            <span>{i18n.t('ui.pages.customer.reservation_time_page.qonaq_sayi_012aa3')}</span>
            <input
              min="1"
              max="100"
              onChange={(event) => changeSelection(date, time, event.target.value)}
              type="number"
              value={peopleCount}
            />
          </label>
          <Button
            className="reservation-time-submit"
            disabled={isChecking || !reservedAt || date < today || !peopleCount || Number(peopleCount) < 1}
            type="submit"
          >
            <Table2 size={18} />
            {isChecking ?i18n.t('ui.pages.customer.reservation_time_page.yoxlanilir_b497d3') :i18n.t('ui.pages.customer.reservation_time_page.bos_masa_yoxla_d81d5f')}
          </Button>
        </form>
        {date && time && !reservedAt ? <p role="alert">{i18n.t('ui.bookingJourney.invalidLocalTime')}</p> : null}

        {dayHours ? <div className="reservation-day-hours" aria-label={i18n.t('ui.arrival.selectedDayHours')}>
          <strong>{i18n.t('ui.arrival.selectedDayHours')}{dayHours.dayOfWeek !== new Date(`${date}T12:00:00Z`).getUTCDay() ? ` · ${i18n.t('ui.arrival.previousDayShift')}` : ''}</strong>
          <span>{i18n.t('ui.arrival.opensAt')} / {i18n.t('ui.arrival.closesAt')}: {dayHours.isClosed ? i18n.t('ui.shared.ui.working_hours_field.baglidir_208993') : <>{dayHours.opensAt} - {dayHours.closesAt}{dayHours.closeDayOffset === 1 ? ' (+1)' : ''}</>}</span>
          {!dayHours.isClosed ? <span>{i18n.t('ui.arrival.lastReservationArrival')}: {dayHours.lastReservationArrivalAt ? <>{dayHours.lastReservationArrivalAt}{dayHours.lastReservationArrivalDayOffset === 1 ? ' (+1)' : ''}</> : i18n.t('ui.arrival.noSeparateLimit')}</span> : null}
        </div> : null}

        {availability && !isAvailabilityBookable(availability) ? (
          <div className="reservation-availability-message warning" role="status">
            <Clock size={20} />
            <span>
              {getAvailabilityMessage(availability, restaurant?.timeZone || undefined)}
            </span>
          </div>
        ) : null}

        {error ? (
          <div className="reservation-availability-message danger" role="alert">
            <Clock size={20} />
            <span>{error}</span>
          </div>
        ) : null}

        <Link className="reservation-secondary-link" to={`/restaurants/${restaurantId}`}>{i18n.t('ui.pages.customer.reservation_time_page.restoran_profiline_qayit_7f2a2c')}</Link>
      </section>
    </main>
  )
}
