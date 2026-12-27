import { ArrowRight, Clock3 } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { ReservationResponse } from '../../shared/api/ecafeApi'
import { i18n } from '../../shared/i18n/i18n'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import { getReservationStatusPresentation, isReservationAwaitingPayment } from '../../shared/lib/reservationStatus'
import { Badge } from '../../shared/ui/Badge'

export function CustomerReservationListItem({ reservation, selected, to, returnSearch }: { reservation: ReservationResponse; selected: boolean; to: string; returnSearch?: string }) {
  const presentation = getReservationStatusPresentation(reservation.status)
  const arrival = reservation.expectedArrivalAt || reservation.reservedAt
  const formatTime = (value: string) => formatReservationDateTime(value, reservation.timeZone || undefined)
  const paymentDeadline = isReservationAwaitingPayment(reservation.status) ? reservation.holdExpiresAt : null
  const responseDeadline = presentation.tone === 'warning' ? reservation.restaurantResponseExpiresAt : null
  const deadline = paymentDeadline || responseDeadline

  return <li>
    <Link className="my-reservation-row" to={to} state={returnSearch === undefined ? undefined : { reservationListSearch: returnSearch }}
      aria-current={selected ? 'true' : undefined}>
      <div className="my-reservation-row-heading">
        <strong>#{reservation.id} · {reservation.restaurantName || i18n.t('ui.myReservations.restaurantFallback')}</strong>
        <Badge tone={presentation.tone}>{presentation.label}</Badge>
      </div>
      <div className="my-reservation-row-facts">
        <time dateTime={arrival}>{formatTime(arrival)}</time>
        <ArrowRight size={16} aria-hidden="true" />
      </div>
      {deadline ? <span className="my-reservation-deadline"><Clock3 size={14} aria-hidden="true" />{i18n.t(paymentDeadline ? 'ui.myReservations.paymentDeadline' : 'ui.myReservations.responseDeadline', { time: formatTime(deadline) })}</span> : null}
    </Link>
  </li>
}
