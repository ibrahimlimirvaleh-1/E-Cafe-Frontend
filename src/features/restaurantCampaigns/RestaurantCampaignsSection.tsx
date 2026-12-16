import { useTranslation } from 'react-i18next'
import { useAuth } from '../../shared/auth/AuthContext'
import { Campaigns } from './Campaigns'

export function RestaurantCampaignsSection({ restaurantId }: { restaurantId: number }) {
  const auth = useAuth(), { i18n } = useTranslation()
  return <Campaigns key={`${auth.scopeRevision}:${i18n.resolvedLanguage}:${restaurantId}`} restaurantId={restaurantId} />
}
