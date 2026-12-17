import { CircleHelp, Clock, ImageOff, MapPin, Phone, Search, SlidersHorizontal, Star, Wallet, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { Restaurant } from '../../entities/types'
import { CampaignDiscoveryBadge } from '../../features/restaurantCampaigns/CampaignDiscoveryBadge'
import { HolidayCatalogHeader } from '../../features/holidayAppearance/HolidayCatalogHeader'
import { catalogApi } from '../../features/restaurantCatalog/catalogApi'
import { canonicalDeposit, catalogQuery, emptyCatalogFilters, validateCatalogFilters } from '../../features/restaurantCatalog/catalogFilters'
import type { CatalogFilterState } from '../../features/restaurantCatalog/CatalogFilterState'
import { useCatalogRead } from '../../features/restaurantCatalog/useCatalogRead'
import { useAuth } from '../../shared/auth/AuthContext'
import { RoleIds, isInRole } from '../../shared/auth/authz'
import { createRestaurantMapEmbedUrl } from '../../shared/config/mapConfig'
import { PageHeader } from '../../shared/ui/PageHeader'
import { PaginationControls } from '../../shared/ui/PaginationControls'
import { SafeImage } from '../../shared/ui/SafeImage'
import { formatDateOnlyAz } from '../../shared/lib/dateFormatting'
import '../../features/restaurantCatalog/catalog.css'

export function RestaurantCatalogPage() {
  const { t, i18n } = useTranslation()
  const { user, scopeRevision } = useAuth()
  const text = (key: string, options?: Record<string, unknown>) => t('ui.catalogFilters.' + key, options)
  const [draft, setDraft] = useState<CatalogFilterState>({ ...emptyCatalogFilters })
  const [applied, setApplied] = useState<CatalogFilterState>({ ...emptyCatalogFilters })
  const [pageNumber, setPageNumber] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [requestRevision, setRequestRevision] = useState(0)
  const [invalid, setInvalid] = useState<'maximum' | 'reservationDate' | null>(null)
  const [mapRestaurant, setMapRestaurant] = useState<Restaurant | null>(null)
  const searchInput = useRef<HTMLInputElement>(null)
  const maxInput = useRef<HTMLInputElement>(null)
  const dateInput = useRef<HTMLInputElement>(null)
  const filterPanel = useRef<HTMLDetailsElement>(null)
  const loadingSlots = useRef(6)
  const query = catalogQuery(applied, pageNumber, pageSize)
  const scope = `${i18n.resolvedLanguage}:${scopeRevision}`
  const groups = useCatalogRead(scope, signal => catalogApi.groups(signal))
  const results = useCatalogRead(`${scope}:${query}:${requestRevision}`, signal => catalogApi.page(query, pageNumber, pageSize, applied.reservationDate, signal))
  const page = results.data
  const pendingDraft = validateCatalogFilters(draft) !== null || catalogQuery(draft, 1, pageSize) !== catalogQuery(applied, 1, pageSize)
  useEffect(() => {
    if (filterPanel.current) filterPanel.current.open = !window.matchMedia('(max-width: 760px)').matches
  }, [])
  useEffect(() => { setMapRestaurant(null) }, [scope])
  useEffect(() => {
    if (page && pageNumber > Math.max(1, page.totalPages)) setPageNumber(Math.max(1, page.totalPages))
    if (page) loadingSlots.current = Math.max(1, page.items.length)
  }, [page, pageNumber])

  function apply(filters: CatalogFilterState) {
    setApplied({ ...filters, search: filters.search.trim(), maximum: filters.depositMode === 'maximum' ? canonicalDeposit(filters.maximum) ?? '' : '' })
    setPageNumber(1)
    setRequestRevision(value => value + 1)
  }
  function submit(event: React.FormEvent) {
    event.preventDefault()
    const error = dateInput.current?.validity.badInput ? 'reservationDate' : validateCatalogFilters(draft)
    setInvalid(error)
    if (error) {
      if (filterPanel.current) filterPanel.current.open = true
      ;(error === 'maximum' ? maxInput : dateInput).current?.focus()
      return
    }
    apply(draft)
  }
  function clear() { setDraft({ ...emptyCatalogFilters }); setInvalid(null); apply(emptyCatalogFilters); searchInput.current?.focus() }
  function remove(key: keyof CatalogFilterState) {
    const patch = key === 'depositMode' ? { depositMode: 'all' as const, maximum: '' } : { [key]: emptyCatalogFilters[key] }
    setDraft(value => ({ ...value, ...patch }))
    setInvalid(null)
    apply({ ...applied, ...patch })
    searchInput.current?.focus()
  }
  const groupName = groups.data?.find(group => String(group.id) === applied.groupId)?.name ?? `${text('groupUnavailable')} (${applied.groupId})`
  const chips: { key: keyof CatalogFilterState; label: string }[] = []
  if (applied.search) chips.push({ key: 'search', label: applied.search })
  if (applied.openNow) chips.push({ key: 'openNow', label: text('openNow') })
  if (applied.reservationDate) chips.push({ key: 'reservationDate', label: applied.reservationDate })
  if (applied.depositMode === 'free') chips.push({ key: 'depositMode', label: text('free') })
  if (applied.depositMode === 'maximum' && applied.maximum) chips.push({ key: 'depositMode', label: text('maxChip', { amount: applied.maximum }) })
  if (applied.groupId) chips.push({ key: 'groupId', label: groupName })
  const selectedGroupMissing = Boolean(draft.groupId && !groups.data?.some(group => String(group.id) === draft.groupId))

  return <main className="page restaurant-catalog-page catalog-filter-page">
    <HolidayCatalogHeader fallback={<PageHeader title={isInRole(user, [RoleIds.Customer]) ? t('ui.pages.customer.restaurant_catalog_page.restoran_sec_ve_rezervasiyaya_basla_e5d257') : t('ui.pages.customer.restaurant_catalog_page.restoranlar_f1a146')} />} />
    <form id="catalog-filters" noValidate onSubmit={submit} className="catalog-filter-search" data-pending={pendingDraft}>
      <label className="catalog-search-field"><Search size={18} aria-hidden="true" /><span className="visually-hidden">{text('search')}</span><input ref={searchInput} type="search" maxLength={100} value={draft.search} onChange={event => setDraft({ ...draft, search: event.target.value })} placeholder={text('searchHint')} /></label>
      <button className="catalog-primary" type="submit"><Search size={17} aria-hidden="true" />{text('searchAction')}</button>
    </form>
    <div className="catalog-filter-layout">
      <details ref={filterPanel} className="catalog-filter-panel" open>
        <summary><SlidersHorizontal size={18} aria-hidden="true" />{text('filters')}</summary>
        <div className="catalog-filter-fields">
          <label className="catalog-open-option"><input form="catalog-filters" type="checkbox" checked={draft.openNow} onChange={event => setDraft({ ...draft, openNow: event.target.checked })} />{text('openNow')}</label>
          <p className="catalog-field-hint">{text('openHint')}</p>
          <label htmlFor="catalog-date">{text('date')}</label>
          <input ref={dateInput} form="catalog-filters" id="catalog-date" type="date" value={draft.reservationDate} aria-invalid={invalid === 'reservationDate'} aria-describedby={invalid === 'reservationDate' ? 'catalog-date-error' : 'catalog-date-hint'} onChange={event => { setDraft({ ...draft, reservationDate: event.target.value }); setInvalid(null) }} />
          {invalid === 'reservationDate' ? <p id="catalog-date-error" className="catalog-field-error" role="alert">{text('invalidDate')}</p> : null}
          <p className="catalog-field-hint" id="catalog-date-hint">{!draft.reservationDate ? text('localToday') + '. ' : ''}{text('dateHint')}</p>
          <fieldset><legend>{text('deposit')}</legend>
            {(['all', 'free', 'maximum'] as const).map(mode => <label key={mode}><input form="catalog-filters" type="radio" name="catalog-deposit-mode" value={mode} checked={draft.depositMode === mode} onChange={() => { setDraft({ ...draft, depositMode: mode }); setInvalid(null) }} />{text(mode)}</label>)}
          </fieldset>
          <div className="catalog-maximum-panel" data-open={draft.depositMode === 'maximum'} aria-hidden={draft.depositMode !== 'maximum'} inert={draft.depositMode !== 'maximum'}><div className="catalog-maximum-fields">
            <label htmlFor="catalog-maximum">{text('maximumLabel')}</label>
            <input ref={maxInput} form="catalog-filters" id="catalog-maximum" inputMode="decimal" type="text" value={draft.maximum} aria-invalid={invalid === 'maximum'} aria-describedby={invalid === 'maximum' ? 'catalog-maximum-error' : 'catalog-maximum-hint'} onChange={event => { setDraft({ ...draft, maximum: event.target.value }); setInvalid(null) }} />
            {invalid === 'maximum' ? <p id="catalog-maximum-error" className="catalog-field-error" role="alert">{text('invalidMaximum')}</p> : null}
            <p id="catalog-maximum-hint" className="catalog-field-hint">{text('maximumHint')}</p>
          </div></div>
          <label htmlFor="catalog-group">{text('group')}</label>
          <select id="catalog-group" form="catalog-filters" value={draft.groupId} disabled={groups.loading} onChange={event => setDraft({ ...draft, groupId: event.target.value })}>
            <option value="">{text('all')}</option>
            {selectedGroupMissing ? <option value={draft.groupId}>{text('groupUnavailable')} ({draft.groupId})</option> : null}
            {groups.data?.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
          </select>
          {groups.loading ? <p className="catalog-field-hint" role="status">{text('groupsLoading')}</p> : null}
          {groups.error ? <div className="catalog-metadata-error" role="alert"><p>{text('groupsFailed')}</p><button type="button" onClick={groups.retry}>{text('retry')}</button></div> : null}
          {groups.data?.length === 0 ? <p className="catalog-field-hint">{text('groupsEmpty')}</p> : null}
          <p id="catalog-draft-state" className="catalog-draft-state" role="status">{pendingDraft ? t('ui.catalogPolish.pendingDraft') : '\u00a0'}</p>
          <button form="catalog-filters" className="catalog-primary catalog-apply" type="submit" data-pending={pendingDraft} aria-describedby={pendingDraft ? 'catalog-draft-state' : undefined}>{pendingDraft ? <span className="catalog-pending-dot" aria-hidden="true" /> : null}{text('apply')}</button>
          <button className="catalog-clear" type="button" onClick={clear}>{text('clear')}</button>
        </div>
      </details>
      <section id="catalog-results" className="catalog-filter-results" aria-label={t('ui.pages.customer.restaurant_catalog_page.restoranlar_f1a146')}>
        <div className="catalog-results-toolbar">
        <p className="catalog-filter-count" role="status">{results.loading ? text('loading') : page ? t('ui.count.restaurants', { count: page.totalCount }) : ''}</p>
        <div className="catalog-active-filters" aria-label={text('active')}>{chips.map(chip => <button type="button" key={chip.key} onClick={() => remove(chip.key)} aria-label={text('remove', { label: chip.label })}><span>{chip.label}</span><X size={14} aria-hidden="true" /></button>)}{chips.length ? <button className="catalog-clear" type="button" onClick={clear}>{text('clear')}</button> : null}</div>
        </div>
        {results.error ? <div className="catalog-result-state" role="alert"><p>{text('resultsFailed')}</p><button type="button" onClick={results.retry}>{text('retry')}</button></div> : null}
        {page?.totalCount === 0 ? <div className="catalog-result-state"><Search size={30} aria-hidden="true" /><h2>{text('empty')}</h2><p>{text('emptyHint')}</p><button type="button" onClick={clear}>{text('clear')}</button></div> : null}
        <div className="restaurant-grid" aria-busy={results.loading}>
          {results.loading ? Array.from({ length: loadingSlots.current }, (_, index) => <div key={`loading-${index}`} className="catalog-card-skeleton" aria-hidden="true"><div className="catalog-skeleton-media" /><div className="catalog-skeleton-body"><span /><span /><span /><span /><span /></div></div>) : null}
          {page?.items.map(restaurant => {
            const url = `/restaurants/${restaurant.id}`
            const hours = restaurant.todayWorkingHours
            const hasRating = restaurant.rating !== null && restaurant.ratingCount != null && restaurant.ratingCount > 0
            const rating = hasRating ? new Intl.NumberFormat(i18n.resolvedLanguage, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(restaurant.rating!) : '\u2014'
            const ratingState = hasRating ? 'rated' : restaurant.ratingCount === 0 ? 'empty' : 'unavailable'
            const ratingLabel = hasRating ? t('ui.restaurantReviews.ratingLink', { average: rating, count: restaurant.ratingCount }) : t(ratingState === 'empty' ? 'ui.restaurantReviews.noRatings' : 'ui.restaurantReviews.ratingUnavailable')
            const depositDate = formatDateOnlyAz(restaurant.depositDate)
            const depositAmount = new Intl.NumberFormat(i18n.resolvedLanguage, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(restaurant.depositAmount) + ' AZN'
            const depositLabel = `${text('deposit')} · ${depositDate}: ${depositAmount}${restaurant.depositAmount === 0 ? ` (${text('free')})` : ''}`
            return <article className="restaurant-card" key={restaurant.id}>
              <div className="catalog-card-visual">
                <Link className="restaurant-card-media" to={url} aria-label={`${t('ui.restaurant.view', { name: restaurant.name })}${restaurant.campaigns?.activeCount ? ` · ${t('ui.campaignDiscovery.badge')}` : ''}`}><CatalogPhoto src={restaurant.image} alt={restaurant.name} />{restaurant.campaigns?.activeCount ? <CampaignDiscoveryBadge /> : null}</Link>
                <div className="catalog-card-metadata">
                  <Link className="catalog-rating-link" data-state={ratingState} to={`/restaurants/${restaurant.id}#restaurant-reviews`} aria-label={ratingLabel} title={ratingLabel}>
                    {ratingState === 'unavailable' ? <CircleHelp size={16} aria-hidden="true" /> : <Star size={16} aria-hidden="true" fill={hasRating ? 'currentColor' : 'none'} />}<strong>{rating}</strong>{hasRating ? <span>({restaurant.ratingCount})</span> : null}
                  </Link>
                  <div className="catalog-deposit-meta"><details className="catalog-deposit-details" onKeyDown={event => { if (event.key === 'Escape') { event.currentTarget.open = false; event.currentTarget.querySelector('summary')?.focus() } }}><summary aria-label={depositLabel} title={depositLabel}><Wallet size={16} aria-hidden="true" /><strong>{depositAmount}</strong></summary><p className="catalog-deposit-explanation">{text('deposit')} · <time className="catalog-deposit-date" dateTime={restaurant.depositDate}>{depositDate}</time>: {depositAmount}{restaurant.depositAmount === 0 ? ` (${text('free')})` : ''}</p></details></div>
                </div>
              </div>
              <div className="restaurant-card-body">
                <p className="catalog-card-group" title={restaurant.restaurantGroupName || undefined}>{restaurant.restaurantGroupName || '\u00a0'}</p>
                <h2><Link to={url} title={restaurant.name}>{restaurant.name}</Link></h2>
                <div className="catalog-card-contact"><button className="restaurant-location-button" type="button" title={restaurant.address} onClick={() => setMapRestaurant(restaurant)}><MapPin size={15} aria-hidden="true" /><span>{restaurant.address}</span></button>
                  {restaurant.phone ? <a className="catalog-card-phone" href={`tel:${restaurant.phone}`} title={restaurant.phone} aria-label={restaurant.phone}><Phone size={16} aria-hidden="true" /></a> : null}
                </div>
                <div className="catalog-card-schedule"><div className={`catalog-card-open ${restaurant.isOpen ? 'is-open' : 'is-closed'}`}><Clock size={14} aria-hidden="true" /><span>{text(restaurant.isOpen ? 'open' : 'closed')}</span></div>
                  <div className="catalog-card-hours">{hours && !hours.isClosed ? `${hours.opensAt} – ${hours.closesAt}${hours.closeDayOffset ? ' (+1)' : ''}` : !hours ? text('hoursUnknown') : ''}</div>
                </div>
                <Link className="catalog-card-view" to={url}>{text('view')}</Link>
              </div>
            </article>
          })}
        </div>
        {page ? <PaginationControls showOnSinglePage ariaLabel={t('ui.pages.customer.restaurant_catalog_page.restoran_sehifeleme_01a408')} pageIndex={page.pageIndex} pageSize={pageSize} totalCount={page.totalCount} totalPages={page.totalPages} hasNextPage={page.hasNextPage} hasPreviousPage={page.hasPreviousPage} onPageChange={setPageNumber} onPageSizeChange={value => { setPageSize(value); setPageNumber(1) }} /> : null}
      </section>
    </div>
    {mapRestaurant ? <RestaurantMapDialog restaurant={mapRestaurant} onClose={() => setMapRestaurant(null)} /> : null}
  </main>
}

function CatalogPhoto({ src, alt }: { src: string; alt: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  if (!src || src === failedSrc) return <span className="catalog-photo-fallback" aria-hidden="true"><ImageOff size={28} /></span>
  return <SafeImage src={src} alt={alt} loading="lazy" onError={() => setFailedSrc(src)} />
}

function RestaurantMapDialog({ restaurant, onClose }: { restaurant: Restaurant; onClose: () => void }) {
  const { t } = useTranslation()
  return <div className="modal-backdrop" role="presentation" onClick={onClose}>
    <section className="map-dialog" role="dialog" aria-modal="true" aria-label={t('ui.restaurant.map', { name: restaurant.name })} onClick={event => event.stopPropagation()}>
      <header><div><span className="eyebrow">{t('ui.pages.customer.restaurant_catalog_page.mekan_a979c9')}</span><h2>{restaurant.name}</h2><p>{restaurant.address}</p></div><button aria-label={t('ui.pages.customer.restaurant_catalog_page.xeriteni_bagla_f59478')} type="button" onClick={onClose}><X size={20} /></button></header>
      <iframe loading="lazy" referrerPolicy="no-referrer-when-downgrade" src={createRestaurantMapEmbedUrl(restaurant)} title={t('ui.restaurant.map', { name: restaurant.name })} />
    </section>
  </div>
}
