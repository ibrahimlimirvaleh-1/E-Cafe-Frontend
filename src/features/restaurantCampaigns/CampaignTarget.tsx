import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshCw } from 'lucide-react'
import { Button } from '../../shared/ui/Button'
import type { Campaign } from './Campaign'
import { campaignApi } from './campaignApi'
import { RestaurantCampaignCard } from './RestaurantCampaignCard'

export function focusCampaign(id: number) {
  const element = document.getElementById(`campaign-${id}`)
  if (element) { element.focus({ preventScroll: true }); element.scrollIntoView({ block: 'start' }) }
}

// The parent keys this read by restaurant, locale, auth scope and target ID.
export function CampaignTarget({ restaurantId, campaignId }: { restaurantId: number; campaignId: number }) {
  const { t } = useTranslation()
  const [result, setResult] = useState<Campaign | null>(null)
  const [state, setState] = useState<'loading' | 'loaded' | 'failed'>('loading')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setState('loading'); setResult(null)
    // Keyset id < beforeId locates the exact target without traversing all pages.
    void campaignApi.list(restaurantId, true, campaignId < 2147483647 ? campaignId + 1 : undefined, controller.signal).then(page => {
      if (!controller.signal.aborted) { setResult(page.items.find(item => item.id === campaignId) ?? null); setState('loaded') }
    }).catch(() => { if (!controller.signal.aborted) setState('failed') })
    return () => controller.abort()
  }, [restaurantId, campaignId, retry])
  useEffect(() => { if (result) focusCampaign(campaignId) }, [result, campaignId])
  if (state === 'loading') return <p role="status">{t('ui.restaurantCampaigns.loading')}</p>
  if (state === 'failed') return <div role="alert"><p>{t('ui.restaurantCampaigns.loadFailed')}</p><Button variant="secondary" type="button" onClick={() => setRetry(value => value + 1)}><RefreshCw size={16} />{t('ui.restaurantCampaigns.retry')}</Button></div>
  return result ? <RestaurantCampaignCard id={`campaign-${result.id}`} content={{ title: result.title, description: result.body, imageUrl: result.imageUrl }} /> : <p role="status">{t('ui.campaignDiscovery.unavailable')}</p>
}
