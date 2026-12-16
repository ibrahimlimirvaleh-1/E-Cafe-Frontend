import { Megaphone, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../shared/auth/AuthContext'
import { hasPermission, RoleIds } from '../../shared/auth/authz'
import { Button, ButtonLink } from '../../shared/ui/Button'
import { RestaurantCampaignCard } from './RestaurantCampaignCard'
import { useCampaignFeed } from './useCampaignFeed'
import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { CampaignTarget, focusCampaign } from './CampaignTarget'
import './campaign-discovery.css'

export function Campaigns({ restaurantId }: { restaurantId: number }) {
  const { t } = useTranslation(), auth = useAuth(), feed = useCampaignFeed(restaurantId, true)
  const tr = (key: string) => t('ui.restaurantCampaigns.' + key)
  const { hash } = useLocation()
  const targetId = /^#campaign-[1-9]\d*$/.test(hash) && Number(hash.slice(10)) <= 2147483647 ? Number(hash.slice(10)) : 0
  const loadedTarget = feed.page?.items.some(item => item.id === targetId)
  useEffect(() => { if (loadedTarget) focusCampaign(targetId) }, [loadedTarget, targetId])
  const manage = auth.isProfileVerified && auth.user?.roleId === RoleIds.Manager && auth.user.restaurantId === String(restaurantId) && hasPermission(auth.user, 'EditRestaurantInfo')
  return <section id="restaurant-campaigns" className="restaurant-campaigns" aria-labelledby="restaurant-campaigns-title">
    <header className="restaurant-campaign-heading"><h2 id="restaurant-campaigns-title"><Megaphone size={21} aria-hidden="true" />{tr('heading')}</h2>{manage ? <ButtonLink variant="secondary" to={`/admin/restaurants/${restaurantId}/campaigns`}>{tr('manage')}</ButtonLink> : null}</header>
    {feed.loading && !feed.page ? <p role="status">{tr('loading')}</p> : null}
    {feed.error ? <div className="restaurant-campaign-status" role="alert"><p>{tr('loadFailed')}</p><Button variant="secondary" type="button" onClick={() => void feed.reload()}><RefreshCw size={16} />{tr('retry')}</Button></div> : null}
    {feed.page?.items.length === 0 ? <p className="restaurant-campaign-empty">{tr('empty')}</p> : null}
    <div className="restaurant-campaign-list">
      {targetId > 0 && !loadedTarget && feed.page && !feed.loading && !feed.error ? <CampaignTarget key={targetId} restaurantId={restaurantId} campaignId={targetId} /> : null}
      {feed.page?.items.map(item => <RestaurantCampaignCard key={item.id} id={`campaign-${item.id}`} content={{ title: item.title, description: item.body, imageUrl: item.imageUrl }} />)}
    </div>
    {feed.page?.hasMore ? <Button type="button" variant="secondary" disabled={feed.loading} onClick={() => void feed.more()}>{tr(feed.loading ? 'loading' : 'moreCampaigns')}</Button> : null}
  </section>
}
