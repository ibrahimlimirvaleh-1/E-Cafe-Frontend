import { Megaphone } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import './campaign-discovery.css'

export function CampaignDiscoveryBadge() {
  const { t } = useTranslation()
  return <span className="campaign-discovery-badge"><Megaphone size={13} aria-hidden="true" /><span>{t('ui.campaignDiscovery.badge')}</span></span>
}
