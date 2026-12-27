import { useEffect, useRef, useState } from 'react'
import { Menu, X } from 'lucide-react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { RoleIds, isInRole } from '../auth/authz'
import { Brand } from './Brand'
import { NotificationBell } from './NotificationBell'
import { ThemeToggle } from './ThemeToggle'
import { UserMenu } from './UserMenu'
import { WorkspaceSwitcher } from './WorkspaceSwitcher'
import { LanguageSwitcher } from './LanguageSwitcher'
import { useTranslation } from 'react-i18next'
import { HolidayPublicProvider } from '../../features/holidayAppearance/HolidayPublicProvider'
import { CustomerFeedbackProvider } from '../../features/customerFeedback/CustomerFeedbackProvider'
import './site-reservation-nav.css'

const stackedHeaderQuery = '(max-width: 1080px)'

export function SiteShell() {
  const { pathname } = useLocation()
  return <HolidayPublicProvider active={pathname === '/'}><CustomerFeedbackProvider><SiteShellContent /></CustomerFeedbackProvider></HolidayPublicProvider>
}

function SiteShellContent() {
  const { t } = useTranslation()
  const { isAuthenticated, user } = useAuth()
  const isCustomer = isInRole(user, [RoleIds.Customer])
  const { pathname, search, key } = useLocation()
  const isReservationRoute = pathname === '/reservations' || pathname === '/confirmation' || /^\/restaurants\/[^/]+\/(reserve|tables)$/.test(pathname)
  const bookingParams = new URLSearchParams(search)
  const isBookingRoute = (isReservationRoute && pathname.startsWith('/restaurants/'))
    || (/^\/restaurants\/[^/]+\/menu$/.test(pathname) && bookingParams.has('reservedAt') && bookingParams.has('tableId'))
  const [stackedHeader, setStackedHeader] = useState(() => window.matchMedia(stackedHeaderQuery).matches)
  const navAfterActions = isBookingRoute && stackedHeader
  const [openBookingNav, setOpenBookingNav] = useState(false)
  const bookingNavButton = useRef<HTMLButtonElement>(null)
  const navRef = useRef<HTMLElement>(null)

  useEffect(() => setOpenBookingNav(false), [key, isCustomer])

  useEffect(() => {
    const media = window.matchMedia(stackedHeaderQuery)
    const update = () => setStackedHeader(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const alignActive = () => {
      const nav = navRef.current
      if (!nav || nav.scrollWidth <= nav.clientWidth) return
      const active = nav.querySelector<HTMLElement>('a.active')
      if (!active) return
      nav.scrollLeft = active.offsetLeft - nav.offsetLeft - (nav.clientWidth - active.clientWidth) / 2
    }
    alignActive()
    window.addEventListener('resize', alignActive)
    return () => window.removeEventListener('resize', alignActive)
  }, [pathname, isCustomer])

  const hasSiteNav = isAuthenticated && isCustomer
  const bookingNavLabel = t(openBookingNav ? 'ui.nav.closeSidebar' : 'ui.nav.openSidebar')
  const siteNav = hasSiteNav ? (
    <nav className="site-nav" aria-label={t('ui.nav.site')} ref={navRef}
      id={isBookingRoute ? 'booking-site-nav' : undefined} data-booking-nav-open={isBookingRoute ? openBookingNav : undefined}>
      <NavLink to="/">{t('ui.nav.restaurants')}</NavLink>
      <NavLink to="/reservations">{t('ui.nav.myReservations')}</NavLink>
      <NavLink to="/orders">{t('ui.nav.myOrders')}</NavLink>
      <NavLink to="/mobile-app">{t('ui.nav.androidApp')}</NavLink>
    </nav>
  ) : null

  return (
    <div className={`app-shell${isReservationRoute ? ' app-shell--reservation' : ''}${isBookingRoute && hasSiteNav ? ' app-shell--booking' : ''}`}>
      <header className="site-topbar" onKeyDown={event => {
        const button = bookingNavButton.current
        if (event.defaultPrevented || event.key !== 'Escape' || !openBookingNav || !button?.getClientRects().length) return
        event.preventDefault()
        setOpenBookingNav(false)
        button.focus()
      }}>
        <div className="site-topbar-inner">
          <Brand />
          {!navAfterActions ? siteNav : null}
          <div className="site-actions">
            <LanguageSwitcher />
            <ThemeToggle />
            <WorkspaceSwitcher mode="site" />
            <NotificationBell />
            <UserMenu />
            {isBookingRoute && hasSiteNav ? (
              <button className="icon-action booking-nav-toggle" type="button" ref={bookingNavButton}
                aria-label={bookingNavLabel} title={bookingNavLabel} aria-expanded={openBookingNav} aria-controls="booking-site-nav"
                onClick={() => setOpenBookingNav(open => !open)}>
                {openBookingNav ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
              </button>
            ) : null}
          </div>
          {navAfterActions ? siteNav : null}
        </div>
      </header>
      <div className="route-transition">
        <Outlet />
      </div>
    </div>
  )
}
