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
const compactHeaderQuery = '(max-width: 520px)'

export function SiteShell() {
  const { pathname } = useLocation()
  return <HolidayPublicProvider active={pathname === '/'}><CustomerFeedbackProvider><SiteShellContent /></CustomerFeedbackProvider></HolidayPublicProvider>
}

function SiteShellContent() {
  const { t } = useTranslation()
  const { isAuthenticated, user } = useAuth()
  const isCustomer = isInRole(user, [RoleIds.Customer])
  const hasSiteNav = isAuthenticated && isCustomer
  const { pathname, search, key } = useLocation()
  const bookingParams = new URLSearchParams(search)
  // Keep the existing Tab order between the compact and full-width headers.
  const usesStackedNavOrder = pathname === '/reservations' || /^\/restaurants\/[^/]+\/(reserve|tables)$/.test(pathname)
    || (/^\/restaurants\/[^/]+\/menu$/.test(pathname) && bookingParams.has('reservedAt') && bookingParams.has('tableId'))
  const [stackedHeader, setStackedHeader] = useState(() => window.matchMedia(stackedHeaderQuery).matches)
  const [compactHeader, setCompactHeader] = useState(() => window.matchMedia(compactHeaderQuery).matches)
  const navAfterActions = compactHeader || (stackedHeader && usesStackedNavOrder)
  const [openNavKey, setOpenNavKey] = useState<string | null>(null)
  const openNav = openNavKey === key
  const navButton = useRef<HTMLButtonElement>(null)
  const navRef = useRef<HTMLElement>(null)

  useEffect(() => setOpenNavKey(null), [key, hasSiteNav, compactHeader])

  useEffect(() => {
    const stacked = window.matchMedia(stackedHeaderQuery)
    const compact = window.matchMedia(compactHeaderQuery)
    const update = () => {
      setStackedHeader(stacked.matches)
      setCompactHeader(compact.matches)
    }
    update()
    stacked.addEventListener('change', update)
    compact.addEventListener('change', update)
    return () => {
      stacked.removeEventListener('change', update)
      compact.removeEventListener('change', update)
    }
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

  const navLabel = t(openNav ? 'ui.nav.closeSidebar' : 'ui.nav.openSidebar')
  const siteNav = hasSiteNav ? (
    <nav className="site-nav" aria-label={t('ui.nav.site')} ref={navRef}
      id="mobile-site-nav" data-mobile-nav-open={openNav}>
      <NavLink to="/">{t('ui.nav.restaurants')}</NavLink>
      <NavLink to="/reservations">{t('ui.nav.myReservations')}</NavLink>
      <NavLink to="/orders">{t('ui.nav.myOrders')}</NavLink>
      <NavLink to="/mobile-app">{t('ui.nav.androidApp')}</NavLink>
    </nav>
  ) : null

  return (
    <div className={`app-shell${hasSiteNav ? ' app-shell--customer-nav' : ''}`}>
      <header className="site-topbar" onKeyDown={event => {
        const button = navButton.current
        if (event.defaultPrevented || event.key !== 'Escape' || !openNav || !button?.getClientRects().length) return
        event.preventDefault()
        setOpenNavKey(null)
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
            {hasSiteNav ? (
              <button className="icon-action booking-nav-toggle" type="button" ref={navButton}
                aria-label={navLabel} title={navLabel} aria-expanded={openNav} aria-controls="mobile-site-nav"
                onClick={() => setOpenNavKey(openKey => openKey === key ? null : key)}>
                {openNav ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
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
