import { ArrowUpRight, CalendarCheck } from 'lucide-react'
import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { ProfileReservationActionProps } from './types/ProfileReservationActionProps'
import { useReservationActionVisibility } from './useReservationActionVisibility'
import './reservation-cta.css'

export function ProfileReservationAction({ restaurantId, restaurantName, reservationDate }: ProfileReservationActionProps) {
  const { t } = useTranslation()
  const anchor = useRef<HTMLAnchorElement>(null), floating = useRef<HTMLAnchorElement>(null)
  const pinned = useReservationActionVisibility(anchor, floating)
  const target = `/restaurants/${restaurantId}/reserve${reservationDate ? `?reservationDate=${encodeURIComponent(reservationDate)}` : ''}`
  const label = t('ui.pages.customer.restaurant_profile_page.rezervasiyaya_basla_64753c')
  return <>
    <Link ref={anchor} className="restaurant-profile-reserve" to={target}><CalendarCheck size={20} aria-hidden="true" /><span>{label}</span><ArrowUpRight size={18} aria-hidden="true" /></Link>
    {createPortal(<div className="profile-reservation-sticky" data-feedback-bottom-surface hidden={!pinned}>
      <strong className="profile-reservation-sticky-name">{restaurantName}</strong>
      <Link ref={floating} className="profile-reservation-sticky-link" to={target}><CalendarCheck size={20} aria-hidden="true" /><span>{label}</span><ArrowUpRight size={18} aria-hidden="true" /></Link>
    </div>, document.body)}
  </>
}
