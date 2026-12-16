import { ChevronDown, Megaphone } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { CampaignContent } from './CampaignContent'
import './restaurant-campaigns.css'

export function RestaurantCampaignCard({ content, id }: { content: CampaignContent; id?: string }) {
  const { t } = useTranslation()
  const titleId = useId()
  const [failedImage, setFailedImage] = useState<string | null>(null)
  const hasImage = Boolean(content.imageUrl && content.imageUrl !== failedImage)
  // This length controls only the reading preview; it is not a content limit.
  const hasLongDescription = Array.from(content.description).length > 240
  return <article id={id} tabIndex={id ? -1 : undefined} className={`restaurant-campaign-card${hasImage ? ' has-image' : ' text-only'}`} aria-labelledby={titleId}>
    {hasImage ? <img className="restaurant-campaign-photo" src={content.imageUrl!} alt="" loading="lazy" onError={() => setFailedImage(content.imageUrl)} /> : null}
    <div className="restaurant-campaign-copy">
      <span className="restaurant-campaign-kind"><Megaphone size={15} aria-hidden="true" />{t('ui.restaurantCampaigns.campaign')}</span>
      <h3 id={titleId}>{content.title}</h3>
      {hasLongDescription ? <div className="restaurant-campaign-reading">
        <p className="restaurant-campaign-excerpt">{content.description}</p>
        <details>
          <summary><span className="campaign-more">{t('ui.restaurantCampaigns.more')}</span><span className="campaign-less">{t('ui.restaurantCampaigns.less')}</span><ChevronDown size={16} aria-hidden="true" /></summary>
          <p className="restaurant-campaign-full">{content.description}</p>
        </details>
      </div> : <p className="restaurant-campaign-full">{content.description}</p>}
    </div>
  </article>
}
