import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { useAuth } from '../../shared/auth/AuthContext'
import { hasPermission } from '../../shared/auth/authz'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { RestaurantCampaignManager } from '../../features/restaurantCampaigns/RestaurantCampaignManager'

export function RestaurantCampaignsPage() {
  const auth = useAuth(), { t } = useTranslation(), { restaurantId = '' } = useParams()
  const allowed = /^[1-9]\d*$/.test(restaurantId) && Number(restaurantId) <= 2147483647 && auth.isProfileVerified && auth.user?.roleId === '3' && auth.user.restaurantId === restaurantId && hasPermission(auth.user, 'EditRestaurantInfo')
  return <main className="admin-page restaurant-campaign-management">{allowed ? <RestaurantCampaignManager key={`${auth.scopeRevision}:${restaurantId}`} rid={Number(restaurantId)} /> : <StatusMessage tone={!auth.isProfileVerified && auth.user?.roleId === '3' ? 'info' : 'danger'} autoHideMs={false}>{t(!auth.isProfileVerified && auth.user?.roleId === '3' ? 'ui.restaurantCampaigns.loading' : 'ui.restaurantCampaigns.denied')}</StatusMessage>}</main>
}
