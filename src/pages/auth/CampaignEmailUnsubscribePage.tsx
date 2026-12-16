import { useEffect, useRef, useState } from 'react'
import { MailMinus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Brand } from '../../shared/layout/Brand'
import { Button } from '../../shared/ui/Button'
import { ApiError } from '../../shared/api/httpClient'
import { campaignEmailApi } from '../../features/restaurantCampaigns/campaignEmailApi'
import { discardCampaignUnsubscribeToken, readCampaignUnsubscribeToken } from '../../features/restaurantCampaigns/campaignUnsubscribeToken'
import '../../features/restaurantCampaigns/campaign-discovery.css'

export function CampaignEmailUnsubscribePage() {
  const { t } = useTranslation()
  const [token, setToken] = useState(readCampaignUnsubscribeToken)
  const [state, setState] = useState<'ready' | 'pending' | 'success' | 'failed' | 'invalid'>('ready')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => { request.current?.abort(); discardCampaignUnsubscribeToken() }, [])
  async function confirm() {
    if (!token || request.current) return
    const controller = new AbortController(); request.current = controller; setState('pending')
    try {
      await campaignEmailApi.unsubscribe(token, controller.signal)
      if (!controller.signal.aborted) { setState('success'); setToken(''); discardCampaignUnsubscribeToken() }
    } catch (error) {
      if (!controller.signal.aborted) {
        const invalid = error instanceof ApiError && [400, 404].includes(error.statusCode)
        setState(invalid ? 'invalid' : 'failed')
        if (invalid) { setToken(''); discardCampaignUnsubscribeToken() }
      }
    } finally { if (!controller.signal.aborted) request.current = null }
  }
  const message = state === 'success' ? 'unsubscribeSuccess' : !token || state === 'invalid' ? 'unsubscribeInvalid' : state === 'failed' ? 'unsubscribeFailed' : 'unsubscribeDescription'
  return <main className="auth-page"><section className="auth-card campaign-email-unsubscribe" aria-busy={state === 'pending'}>
    <Brand /><MailMinus size={28} aria-hidden="true" />
    <h1>{t('ui.campaignDiscovery.unsubscribeTitle')}</h1>
    <p role="status">{t(`ui.campaignDiscovery.${message}`)}</p>
    <p>{t('ui.campaignDiscovery.emailOnly')}</p>
    {token && state !== 'success' ? <Button type="button" disabled={state === 'pending'} onClick={() => void confirm()}><MailMinus size={18} />{t(state === 'pending' ? 'ui.restaurantCampaigns.saving' : 'ui.campaignDiscovery.unsubscribeConfirm')}</Button> : null}
  </section></main>
}
