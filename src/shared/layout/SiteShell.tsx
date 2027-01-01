import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Menu, Store, X } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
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
import { restaurantSalesPath } from '../../features/packageCatalog/packageCatalog'
import './site-reservation-nav.css'
import './site-catalog-nav.css'

const stackedHeaderQuery = '(max-width: 1080px)'
const compactHeaderQuery = '(max-width: 520px)'
const catalogSalesLinkSelector = '[data-catalog-sales-link]'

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
  const isCatalog = pathname === '/'
  const isGuestCatalog = isCatalog && !isAuthenticated
  const bookingParams = new URLSearchParams(search)
  // Keep the existing Tab order between the compact and full-width headers.
  const usesStackedNavOrder = isCatalog || pathname === '/reservations' || /^\/restaurants\/[^/]+\/(reserve|tables)$/.test(pathname)
    || (/^\/restaurants\/[^/]+\/menu$/.test(pathname) && bookingParams.has('reservedAt') && bookingParams.has('tableId'))
  const [stackedHeader, setStackedHeader] = useState(() => window.matchMedia(stackedHeaderQuery).matches)
  const [compactHeader, setCompactHeader] = useState(() => window.matchMedia(compactHeaderQuery).matches)
  const navAfterActions = compactHeader || (stackedHeader && usesStackedNavOrder)
  const [openNavKey, setOpenNavKey] = useState<string | null>(null)
  const openNav = openNavKey === key
  const navButton = useRef<HTMLButtonElement>(null)
  const navRef = useRef<HTMLElement>(null)
  const shellRef = useRef<HTMLDivElement>(null)
  const previousSalesFocus = useRef<HTMLAnchorElement | null>(null)

  useEffect(() => setOpenNavKey(null), [key, hasSiteNav, compactHeader])

  useEffect(() => {
    const stacked = window.matchMedia(stackedHeaderQuery)
    const compact = window.matchMedia(compactHeaderQuery)
    const sync = () => {
      setStackedHeader(stacked.matches)
      setCompactHeader(compact.matches)
    }
    const update = () => {
      const focused = document.activeElement
      previousSalesFocus.current = focused instanceof HTMLAnchorElement
        && focused.matches(catalogSalesLinkSelector) && shellRef.current?.contains(focused) ? focused : null
      sync()
    }
    sync()
    stacked.addEventListener('change', update)
    compact.addEventListener('change', update)
    return () => {
      stacked.removeEventListener('change', update)
      compact.removeEventListener('change', update)
    }
  }, [])

  useLayoutEffect(() => {
    const previous = previousSalesFocus.current
    previousSalesFocus.current = null
    if (!previous || !isCatalog) return
    const focused = document.activeElement
    if (focused !== document.body && (focused !== previous || previous.getClientRects().length > 0)) return
    const links = shellRef.current?.querySelectorAll<HTMLAnchorElement>(catalogSalesLinkSelector) ?? []
    const visible = Array.from(links).find(link => link.getClientRects().length > 0)
    visible?.focus()
  }, [compactHeader, stackedHeader, isCatalog, key])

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
  const catalogSalesLink = isCatalog && !compactHeader ? (
    <Link className="site-catalog-sales-link" data-catalog-sales-link to={restaurantSalesPath}>
      <Store size={17} aria-hidden="true" />{t('ui.restaurantSales.software')}
    </Link>
  ) : null
  const siteNav = hasSiteNav ? (
    <nav className="site-nav" aria-label={t('ui.nav.site')} ref={navRef}
      id="mobile-site-nav" data-mobile-nav-open={openNav}>
      <NavLink to="/">{t('ui.nav.restaurants')}</NavLink>
      <NavLink to="/reservations">{t('ui.nav.myReservations')}</NavLink>
      <NavLink to="/orders">{t('ui.nav.myOrders')}</NavLink>
      <NavLink to="/mobile-app">{t('ui.nav.androidApp')}</NavLink>
      {catalogSalesLink}
    </nav>
  ) : null

  return (
    <div className={`app-shell${hasSiteNav ? ' app-shell--customer-nav' : ''}`} ref={shellRef} data-compact-header={compactHeader}>
      <header className={`site-topbar${isGuestCatalog ? ' site-topbar--guest-catalog' : isCatalog && hasSiteNav ? ' site-topbar--customer-catalog' : ''}`} onKeyDown={event => {
        const button = navButton.current
        if (event.defaultPrevented || event.key !== 'Escape' || !openNav || !button?.getClientRects().length) return
        event.preventDefault()
        setOpenNavKey(null)
        button.focus()
      }}>
        <div className="site-topbar-inner">
          {isGuestCatalog ? <div className="site-catalog-brand"><Brand />{catalogSalesLink}</div> : <Brand />}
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
