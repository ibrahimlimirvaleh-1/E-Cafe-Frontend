import { ArrowRight, Megaphone } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import './campaign-discovery.css'

export function CampaignProfileTeaser({ title, target }: { title: string; target: string }) {
  const { t } = useTranslation()
  return <section className="campaign-profile-teaser" aria-label={t('ui.restaurantCampaigns.heading')}>
    <span className="campaign-profile-teaser-icon" aria-hidden="true"><Megaphone size={19} /></span>
    <div className="campaign-profile-teaser-copy"><small>{t('ui.restaurantCampaigns.heading')}</small><strong title={title}>{title}</strong></div>
    <Link to={target}>{t('ui.campaignDiscovery.open')}<ArrowRight size={16} aria-hidden="true" /></Link>
  </section>
}
