import { useTranslation } from 'react-i18next'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import './reservation-booking-facts.css'

function formatBookingTime(value: string, timeZone?: string | null) {
  try {
    return formatReservationDateTime(value, timeZone || 'Asia/Baku')
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return formatReservationDateTime(value, 'Asia/Baku')
  }
}

export function ReservationBookingFacts({ reservedAt, timeZone, peopleCount, tableName, depositAmount }: {
  reservedAt: string
  timeZone?: string | null
  peopleCount: number
  tableName?: string
  depositAmount?: number
}) {
  const { t } = useTranslation()
  return <dl className="reservation-booking-facts">
    <div><dt>{t('ui.pages.customer.confirmation_page.tarix_ve_saat_d1a058')}</dt><dd><time dateTime={reservedAt}>{formatBookingTime(reservedAt, timeZone)}</time></dd></div>
    <div><dt>{t('ui.pages.customer.confirmation_page.qonaq_sayi_012aa3')}</dt><dd>{t('ui.count.guests', { count: peopleCount })}</dd></div>
    {tableName ? <div><dt>{t('ui.pages.customer.confirmation_page.masa_058c4c')}</dt><dd>{tableName}</dd></div> : null}
    {depositAmount !== undefined ? <div><dt>{t('ui.pages.customer.confirmation_page.depozit_4a14b8')}</dt><dd>{depositAmount > 0 ? `${depositAmount.toFixed(2)} AZN` : t('ui.pages.customer.confirmation_page.teleb_olunmur_46f021')}</dd></div> : null}
  </dl>
}
