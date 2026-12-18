import { RefreshCw, RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import type { useReviewOperation } from './useReviewOperation'

export function ReviewOperationStatus({ operation, allowRetry = true }: { operation: ReturnType<typeof useReviewOperation>; allowRetry?: boolean }) {
  const { t } = useTranslation()
  const message = operation.busy ? operation.phase === 'checking' ? 'checking' : 'sending' : operation.error || (operation.last ? 'recorded' : null)
  if (!message) return null
  return <div className="reviews-operation-status" role="status" aria-live="polite">
    <p>{t('ui.restaurantReviews.' + message)}</p>
    {operation.pending && !operation.busy && operation.phase !== 'blocked' ? <div className="reviews-actions"><Button type="button" variant="secondary" onClick={() => void operation.check()}><RefreshCw size={15} aria-hidden="true" />{t('ui.restaurantReviews.checkResult')}</Button>
      {operation.phase === 'retry' && allowRetry ? <Button type="button" onClick={() => void operation.retry()}><RotateCcw size={15} aria-hidden="true" />{t('ui.restaurantReviews.retrySame')}</Button> : null}</div> : null}
  </div>
}
