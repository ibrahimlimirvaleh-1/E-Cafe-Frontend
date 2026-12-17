import { MessageSquare, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'

export function ReviewsReadState({ state, retry }: { state: 'loading' | 'error' | 'empty'; retry?: () => void }) {
  const { t } = useTranslation()
  if (state === 'loading') return <div className="reviews-read-state" role="status"><span>{t('ui.restaurantReviews.loading')}</span></div>
  return <div className="reviews-read-state" role={state === 'error' ? 'alert' : undefined}>
    <MessageSquare size={27} aria-hidden="true" /><h3>{t(state === 'error' ? 'ui.restaurantReviews.loadFailed' : 'ui.restaurantReviews.empty')}</h3>
    {state === 'error' && retry ? <Button type="button" variant="secondary" onClick={retry}><RefreshCw size={16} aria-hidden="true" />{t('ui.restaurantReviews.retry')}</Button> : null}
  </div>
}
