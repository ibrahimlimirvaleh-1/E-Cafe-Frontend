import { ArrowLeft, BookOpen, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { preselectionApi } from '../../features/preselection/preselectionApi'
import { useWorkspaceOrderRead } from '../../features/workspaceOrders/useWorkspaceOrderRead'
import { ecafeApi } from '../../shared/api/ecafeApi'
import { getCurrentLanguage } from '../../shared/i18n/i18n'
import { Button } from '../../shared/ui/Button'
import { PageHeader } from '../../shared/ui/PageHeader'
import { SafeImage } from '../../shared/ui/SafeImage'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { useAuth } from '../../shared/auth/AuthContext'
import { ReservationInitialSelectionPage } from '../../features/reservationCreation/ReservationInitialSelectionPage'
import { MenuItemReviews } from '../../features/visitReviews/MenuItemReviews'

// Only a verified customer booking scope may enter atomic reservation creation.
export function MenuSelectionPage() {
  const auth = useAuth(), [params] = useSearchParams()
  if (params.get('reservedAt') && params.get('tableId') && auth.isAuthReady && auth.isProfileVerified && auth.user?.roleId === '5') return <ReservationInitialSelectionPage />
  return <MenuBrowsePage />
}
function MenuBrowsePage() {
  const { t } = useTranslation(), { restaurantId = '' } = useParams(), [params] = useSearchParams()
  const [category, setCategory] = useState('all'), [revision, setRevision] = useState(0)
  const valid = /^[1-9]\d*$/.test(restaurantId) && Number(restaurantId) <= 2147483647
  const booking = Boolean(params.get('reservedAt') || params.get('tableId'))
  const menu = useWorkspaceOrderRead(`menu-browse:${restaurantId}:${getCurrentLanguage()}`, valid, revision, () => ecafeApi.menu.publicMenuStrict(restaurantId))
  const availability = useWorkspaceOrderRead(`preselection-public:${restaurantId}`, valid && booking, revision, signal => preselectionApi.availability(Number(restaurantId), signal))
  const backParams = new URLSearchParams()
  for (const key of ['reservedAt', 'peopleCount', 'tableId']) if (params.get(key)) backParams.set(key, params.get(key)!)
  useEffect(() => setCategory('all'), [restaurantId])
  const items = (menu.data?.items || []).filter(item => category === 'all' || item.categoryId === category)
  return <main className="page reservation-menu-page menu-browse-page">
    {booking && valid ? <Link className="preselection-back" to={`/restaurants/${restaurantId}/tables?${backParams}`}><ArrowLeft size={16} />{t('ui.preselection.backToTables')}</Link> : null}
    <PageHeader title={t('ui.preselection.menuTitle')} />
    {booking ? <StatusMessage tone="info" autoHideMs={false} dismissible={false}>{t(availability.loading ? 'ui.preselection.loading' : availability.data && !availability.data.ready ? 'ui.preselection.notReady' : 'ui.preselection.menuReadonly')}</StatusMessage> : null}
    {!valid || menu.error ? <StatusMessage tone="danger" autoHideMs={false} dismissible={false}>{t('ui.preselection.menuLoadFailed')}</StatusMessage> : null}
    {menu.error ? <Button type="button" variant="secondary" onClick={() => setRevision(v => v + 1)}><RefreshCw size={16} />{t('ui.preselection.refresh')}</Button> : null}
    {menu.loading ? <p role="status">{t('ui.preselection.loading')}</p> : null}
    <div className="category-tabs"><button type="button" className={category === 'all' ? 'active' : ''} onClick={() => setCategory('all')}>{t('ui.pages.customer.menu_selection_page.hamisi_fba8f8')}</button>{menu.data?.categories.map(item => <button type="button" key={item.id} className={category === item.id ? 'active' : ''} onClick={() => setCategory(item.id)}>{item.name}</button>)}</div>
    {!menu.loading && !menu.error && valid && items.length === 0 ? <p><BookOpen size={18} /> {t('ui.pages.customer.menu_selection_page.bu_restoran_ucun_menyu_tapilmadi_468b62')}</p> : null}
    <div className="menu-grid">{items.map(item => <article className="menu-card" key={item.id}><div className="menu-card-image"><SafeImage src={item.image} alt={item.name} /></div><div className="menu-card-body"><div><h2>{item.name}</h2><strong>{item.price.toFixed(2)} AZN</strong></div><p>{item.description}</p><MenuItemReviews key={`${restaurantId}:${item.id}`} restaurantId={restaurantId} itemId={item.id} itemName={item.name} /></div></article>)}</div>
  </main>
}
