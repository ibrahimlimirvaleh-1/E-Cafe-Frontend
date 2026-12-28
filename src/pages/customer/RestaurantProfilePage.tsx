import { i18n } from '../../shared/i18n/i18n'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ArrowUpRight, BookOpen, ChevronDown, Clock, Maximize2, MapPin, MessageSquare, Phone, Star, Table2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import type { Restaurant, Table } from '../../entities/types'
import { ecafeApi } from '../../shared/api/ecafeApi'
import { useAuth } from '../../shared/auth/AuthContext'
import { RoleIds, isInRole } from '../../shared/auth/authz'
import { useAsyncData } from '../../shared/hooks/useAsyncData'
import { ContractGuardNotice } from '../../shared/ui/GuardNotice'
import { SafeImage } from '../../shared/ui/SafeImage'
import { WorkingHoursList } from '../../shared/ui/WorkingHoursField'
import { formatWorkingHoursSummary, getRestaurantOpenState } from '../../shared/lib/workingHours'
import './restaurant-profile.css'
import { RestaurantPhotoDialog } from './RestaurantPhotoDialog'
import { RestaurantCampaignsSection } from '../../features/restaurantCampaigns/RestaurantCampaignsSection'
import { CampaignProfileTeaser } from '../../features/restaurantCampaigns/CampaignProfileTeaser'
import { lazyRoute } from '../../shared/routing/lazyRoute'
import type { ReviewSummaryData } from '../../features/restaurantReviews/types/ReviewSummaryData'
import { useFeedbackRestaurantContext } from '../../features/customerFeedback/useFeedbackRestaurantContext'
import { usePublicPanoramas } from '../../features/tablePanorama/usePublicPanoramas'
import { ProfileTableCard } from './ProfileTableCard'
import { ProfileReservationAction } from '../../features/reservationCta/ProfileReservationAction'
import { MenuItemReviews } from '../../features/visitReviews/MenuItemReviews'
import { PublicVisitReviews } from '../../features/visitReviews/PublicVisitReviews'

const RestaurantReviewsSection = lazyRoute(() => import('../../features/restaurantReviews/RestaurantReviewsSection').then(module => ({ default: module.RestaurantReviewsSection })))
type ProfilePanel = 'tables' | 'menu' | 'reviews' | 'serviceReviews'
const panelFromHash = (hash: string): ProfilePanel =>
  hash === '#restaurant-reviews' ? 'reviews' : hash === '#service-reviews' ? 'serviceReviews' : 'tables'

export function RestaurantProfilePage() {
  const { i18n: translation } = useTranslation()
  const language = translation.resolvedLanguage || translation.language
  const { restaurantId = 'saffron-premium' } = useParams()
  const [searchParams] = useSearchParams()
  const reservationDate = searchParams.get('reservationDate')
  const { user, scopeRevision } = useAuth()
  const location = useLocation()
  const [panelScope, setPanelScope] = useState<{ restaurantId: string; panel: ProfilePanel }>({ restaurantId, panel: panelFromHash(location.hash) })
  useEffect(() => {
    const panel = panelFromHash(location.hash)
    if (panel !== 'tables') setPanelScope({ restaurantId, panel })
  }, [location.hash, restaurantId])
  const activePanel = panelScope.restaurantId === restaurantId ? panelScope.panel : panelFromHash(location.hash)
  return <RestaurantProfileContent key={`${restaurantId}:${language}:${scopeRevision}:${user?.userId}:${user?.roleId}:${user?.restaurantId}`} restaurantId={restaurantId} reservationDate={reservationDate} activePanel={activePanel} onPanelChange={panel => setPanelScope({ restaurantId, panel })} />
}

function RestaurantProfileContent({ restaurantId, reservationDate, activePanel, onPanelChange }: { restaurantId: string; reservationDate: string | null; activePanel: ProfilePanel; onPanelChange: (panel: ProfilePanel) => void }) {
  const { user } = useAuth()
  const isCustomer = isInRole(user, [RoleIds.Customer])
  const canStartReservation = !user || isCustomer
  const [visited, setVisited] = useState({ tables: activePanel === 'tables', menu: activePanel === 'menu' })
  const setActivePanel = (panel: ProfilePanel) => {
    if (panel === 'tables' || panel === 'menu') setVisited(old => ({ ...old, [panel]: true }))
    onPanelChange(panel)
    if (panel === 'reviews' || panel === 'serviceReviews') requestAnimationFrame(() => document.getElementById('restaurant-profile-content')?.scrollIntoView({ block: 'start' }))
  }
  const [activeCategoryId, setActiveCategoryId] = useState('')
  const [photoOpen, setPhotoOpen] = useState(false)
  const [reviewSummary, setReviewSummary] = useState<ReviewSummaryData | null | undefined>()
  const [reload, setReload] = useState({ profile: 0, tables: 0, menu: 0 })
  const retryRead = (key: 'profile' | 'tables' | 'menu') => setReload(old => ({ ...old, [key]: old[key] + 1 }))
  const profileRead = useAsyncData<Restaurant | null>(signal => ecafeApi.restaurants.detailStrict(restaurantId, signal), null, [reload.profile])
  const restaurant = profileRead.data
  const panoramaTarget = usePublicPanoramas(restaurantId, activePanel === 'tables')
  useFeedbackRestaurantContext(restaurant?.id === restaurantId ? restaurant.id : undefined, restaurant?.id === restaurantId ? restaurant.name : undefined)
  const rating = reviewSummary === undefined ? restaurant?.rating ?? null : reviewSummary?.average ?? null
  const ratingCount = reviewSummary === undefined ? restaurant?.ratingCount ?? null : reviewSummary?.count ?? null
  const latestCampaign = restaurant?.id === restaurantId ? restaurant.campaigns?.latest : null
  const tableRead = useAsyncData<Table[] | null>(signal => ecafeApi.tables.listPublicStrict(restaurantId, signal), null, [reload.tables], visited.tables)
  const menuRead = useAsyncData<Awaited<ReturnType<typeof ecafeApi.menu.publicMenuStrict>> | null>(signal => ecafeApi.menu.publicMenuStrict(restaurantId, { signal, strictResponse: true }), null, [reload.menu], visited.menu)
  const tables = tableRead.data ?? [], tablesLoading = tableRead.isLoading || tableRead.data === null && !tableRead.error
  const menuData = menuRead.data ?? { categories: [], items: [] }, menuLoading = menuRead.isLoading || menuRead.data === null && !menuRead.error

  const menuItemsByCategory = useMemo(
    () => menuData.categories.map((category) => ({
      category,
      items: menuData.items.filter((item) => item.categoryId === category.id),
    })),
    [menuData],
  )
  const selectedCategoryId = activeCategoryId || menuItemsByCategory[0]?.category.id || ''
  const selectedCategory = menuItemsByCategory.find((entry) => entry.category.id === selectedCategoryId) ?? menuItemsByCategory[0]

  if (!restaurant) {
    return (
      <main className="page">
        {profileRead.error ? <div role="alert"><p>{i18n.t('ui.profileRead.failed')}</p><button className="ui-button ui-button-secondary" type="button" onClick={() => retryRead('profile')}>{i18n.t('ui.route.retry')}</button></div> : <p className="online-only">{i18n.t('ui.pages.customer.restaurant_profile_page.restoran_profili_yuklenir_c50c4e')}</p>}
      </main>
    )
  }

  const openState = getRestaurantOpenState(restaurant.workingHours, restaurant.timeZone, restaurant.isOpen)
  const tableLabel = i18n.t('ui.pages.customer.table_selection_page.masa_058c4c')

  return (
    <main className={`page restaurant-profile-page${canStartReservation ? ' has-reservation-action' : ''}`}>
      <section className="restaurant-profile-cover" aria-labelledby="restaurant-profile-title">
        <SafeImage src={restaurant.image} alt={restaurant.name} fetchPriority="high" />
        <div className="restaurant-profile-cover-toolbar">
          <Link to="/" className="restaurant-profile-back" title={i18n.t('ui.nav.restaurants')}><ArrowLeft size={17} aria-hidden="true" />{i18n.t('ui.nav.restaurants')}</Link>
          <button type="button" className="restaurant-profile-photo-open" onClick={() => setPhotoOpen(true)} aria-label={i18n.t('ui.restaurantProfile.viewPhoto')} title={i18n.t('ui.restaurantProfile.viewPhoto')}><Maximize2 size={18} aria-hidden="true" /></button>
        </div>
        <div className="restaurant-profile-cover-caption">
          <div>
            <span className={`restaurant-profile-status${openState.isOpen ? ' is-open' : ''}`}><span aria-hidden="true" />{openState.label}</span>
            {restaurant.cuisine ? <p>{restaurant.cuisine}</p> : null}
            <h1 id="restaurant-profile-title">{restaurant.name}</h1>
          </div>
          <div className="restaurant-profile-cover-actions">
            {rating !== null && ratingCount !== null && ratingCount > 0 ? <button type="button" className="restaurant-profile-rating" onClick={() => setActivePanel('reviews')} aria-label={i18n.t('ui.restaurantReviews.ratingLink', { average: rating, count: ratingCount })}><Star size={16} fill="currentColor" aria-hidden="true" />{rating.toFixed(1)} · {ratingCount}</button> : null}
            {canStartReservation ? <ProfileReservationAction restaurantId={restaurant.id} restaurantName={restaurant.name} reservationDate={reservationDate} /> : null}
          </div>
        </div>
      </section>
      {latestCampaign ? <CampaignProfileTeaser title={latestCampaign.title} target={`#campaign-${latestCampaign.id}`} /> : null}
      <section className="restaurant-profile-information" aria-label={i18n.t('ui.pages.customer.restaurant_profile_page.restoran_profili_76281b')}>
        <div className="restaurant-profile-contact">
          <div className="restaurant-profile-address" title={restaurant.address}><MapPin size={19} aria-hidden="true" /><div><small>{i18n.t('ui.restaurantProfile.address')}</small><span>{restaurant.address}</span></div></div>
          {restaurant.phone ? <a href={`tel:${restaurant.phone}`}><Phone size={19} aria-hidden="true" /><div><small>{i18n.t('ui.restaurantProfile.phone')}</small><span>{restaurant.phone}</span></div><ArrowUpRight size={15} aria-hidden="true" /></a> : null}
        </div>
        <details className="restaurant-profile-hours">
          <summary>
            <Clock size={18} aria-hidden="true" />
            <span>{i18n.t('ui.workingHours.editor.hours')}</span>
            <strong>{formatWorkingHoursSummary(restaurant.workingHours, restaurant.timeZone, restaurant.todayWorkingHours)}</strong>
            <ChevronDown className="restaurant-profile-hours-chevron" size={18} aria-hidden="true" />
          </summary>
          <WorkingHoursList workingHours={restaurant.workingHours} variant="profile" />
        </details>
        {!restaurant.hasActiveContract ? <ContractGuardNotice active={false} /> : null}
      </section>
      {restaurant.id === restaurantId && /^[1-9]\d*$/.test(restaurantId) && Number(restaurantId) <= 2147483647 ? <RestaurantCampaignsSection restaurantId={Number(restaurantId)} /> : null}
      <div className="restaurant-profile-navigation" role="group" aria-label={i18n.t('ui.pages.customer.restaurant_profile_page.restoran_profili_76281b')}>
        <button aria-pressed={activePanel === 'tables'} aria-controls="restaurant-profile-content" type="button" onClick={() => setActivePanel('tables')}><Table2 size={18} aria-hidden="true" />{i18n.t('ui.pages.customer.restaurant_profile_page.stollar_7880ee')}<span>{tablesLoading || !tableRead.data ? '\u2014' : tables.length}</span></button>
        <button aria-pressed={activePanel === 'menu'} aria-controls="restaurant-profile-content" type="button" onClick={() => setActivePanel('menu')}><BookOpen size={18} aria-hidden="true" />{i18n.t('ui.pages.customer.restaurant_profile_page.menyu_da3241')}<span>{menuLoading || !menuRead.data ? '\u2014' : menuData.items.length}</span></button>
        <button aria-pressed={activePanel === 'reviews'} aria-controls="restaurant-profile-content" type="button" onClick={() => setActivePanel('reviews')}><MessageSquare size={18} aria-hidden="true" />{i18n.t('ui.restaurantReviews.title')}<span>{ratingCount ?? '\u2014'}</span></button>
        <button aria-pressed={activePanel === 'serviceReviews'} aria-controls="restaurant-profile-content" type="button" onClick={() => setActivePanel('serviceReviews')}><Star size={18} aria-hidden="true" />{i18n.t('ui.visitReviews.service')}</button>
      </div>

      <section className="public-profile-section" id="restaurant-profile-content">
        {(activePanel === 'tables' || activePanel === 'menu') && (activePanel === 'tables' ? tableRead.error : menuRead.error) ? <div role="alert"><p>{i18n.t('ui.profileRead.failed')}</p><button className="ui-button ui-button-secondary" type="button" onClick={() => retryRead(activePanel)}>{i18n.t('ui.route.retry')}</button></div> : null}
        {activePanel === 'reviews' && /^[1-9]\d*$/.test(restaurantId) && Number(restaurantId) <= 2147483647 ? <RestaurantReviewsSection restaurantId={Number(restaurantId)} restaurantName={restaurant.name} onSummary={setReviewSummary} /> : null}
        {activePanel === 'serviceReviews' && /^[1-9]\d*$/.test(restaurantId) && Number(restaurantId) <= 2147483647 ? <PublicVisitReviews restaurantId={Number(restaurantId)} /> : null}
        {activePanel === 'tables' ? (
          <>
            <div className="section-heading">
              <span className="eyebrow">{i18n.t('ui.pages.customer.restaurant_profile_page.stollar_7880ee')}</span>
              <h2>{i18n.t('ui.pages.customer.restaurant_profile_page.stollar_7880ee')}</h2>
            </div>
            {tablesLoading ? <p className="online-only">{i18n.t('ui.pages.customer.restaurant_profile_page.stollar_yuklenir_c52fd0')}</p> : null}
            {!tablesLoading && !tableRead.error && tables.length === 0 ? <p className="online-only">{i18n.t('ui.pages.customer.restaurant_profile_page.bu_restoran_ucun_stol_tapilmadi_e9a52d')}</p> : null}
            <div className="choice-grid public-profile-grid">
              {tables.map((table) => (
                <ProfileTableCard key={table.id} table={table} target={panoramaTarget(table.id, restaurant.name, table.name || `${tableLabel} ${table.number}`)} />
              ))}
            </div>
          </>
        ) : null}

        {activePanel === 'menu' ? (
          <>
            <div className="section-heading">
              <span className="eyebrow">{i18n.t('ui.pages.customer.restaurant_profile_page.menyu_da3241')}</span>
              <h2>{i18n.t('ui.pages.customer.restaurant_profile_page.menyu_da3241')}</h2>
            </div>
            {menuLoading ? <p className="online-only">{i18n.t('ui.pages.customer.restaurant_profile_page.menyu_yuklenir_b8bb64')}</p> : null}
            {!menuLoading && !menuRead.error && menuData.items.length === 0 ? <p className="online-only">{i18n.t('ui.pages.customer.restaurant_profile_page.bu_restoran_ucun_menyu_tapilmadi_468b62')}</p> : null}
            {menuItemsByCategory.length > 0 ? (
              <div className="public-menu-board">
                <div className="menu-category-tabs" aria-label={i18n.t('ui.pages.customer.restaurant_profile_page.menyu_kateqoriyalari_e23076')}>
                  {menuItemsByCategory.map(({ category, items }) => (
                    <button
                      className={category.id === selectedCategory?.category.id ? 'active' : ''}
                      aria-pressed={category.id === selectedCategory?.category.id}
                      key={category.id}
                      onClick={() => setActiveCategoryId(category.id)}
                      type="button"
                    >
                      <strong>{category.name}</strong>
                      <small>{i18n.t('ui.count.dishes', { count: items.length })}</small>
                    </button>
                  ))}
                </div>
                <div className="public-menu-table">
                  {selectedCategory?.items.map((item) => (
                    <article className="public-menu-row" key={item.id}>
                      <SafeImage src={item.image} alt={item.name} />
                      <div>
                        <strong>{item.name}</strong>
                        {item.description ? <small>{item.description}</small> : null}
                        <MenuItemReviews restaurantId={restaurantId} itemId={item.id} itemName={item.name} restaurantName={restaurant.name} />
                      </div>
                      <span>{i18n.t('ui.count.sales', { count: item.salesCount ?? 0 })}</span>
                      <b>{item.price.toFixed(2)} ₼</b>
                    </article>
                  ))}
                  {selectedCategory && selectedCategory.items.length === 0 ? (
                    <p className="online-only">{i18n.t('ui.pages.customer.restaurant_profile_page.bu_kateqoriyada_yemek_yoxdur_05d38c')}</p>
                  ) : null}
                </div>
              </div>
            ) : null}
          </>
        ) : null}
      </section>
      {photoOpen ? <RestaurantPhotoDialog src={restaurant.image} name={restaurant.name} onClose={() => setPhotoOpen(false)} /> : null}
    </main>
  )
}
