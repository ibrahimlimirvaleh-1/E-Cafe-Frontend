import { RefreshCw, RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import type { useVisitFeedbackOperation } from './useVisitFeedbackOperation'

export function VisitFeedbackOperationStatus({ operation, onReload }: { operation: ReturnType<typeof useVisitFeedbackOperation>; onReload?: () => Promise<void> }) {
  const { t } = useTranslation()
  const message = operation.busy ? operation.phase : operation.message
  if (!message) return null
  return <div className="reviews-operation-status" role="status" aria-live="polite">
    <p>{t(`ui.restaurantReviews.${message}`)}</p>
    {operation.pending && !operation.busy && operation.phase !== 'blocked' ? <div className="reviews-actions">
      <Button type="button" variant="secondary" onClick={operation.check}><RefreshCw size={16} aria-hidden="true" />{t('ui.restaurantReviews.checkResult')}</Button>
      {operation.phase === 'retry' ? <Button type="button" onClick={operation.retry}><RotateCcw size={16} aria-hidden="true" />{t('ui.restaurantReviews.retrySame')}</Button> : null}
    </div> : null}
    {operation.phase === 'conflict' && onReload ? <Button type="button" variant="secondary" onClick={() => void onReload().catch(() => {})}>
      <RefreshCw size={16} aria-hidden="true" />{t('ui.restaurantReviews.retry')}
    </Button> : null}
  </div>
}
