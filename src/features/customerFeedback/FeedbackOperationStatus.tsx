import { LoaderCircle, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { FeedbackOperation } from './types/FeedbackOperation'

export function FeedbackOperationStatus({ operation, reviewLatest }: { operation: FeedbackOperation; reviewLatest?: () => void }) {
  const { t } = useTranslation()
  return <div className="feedback-operation" aria-live="polite" aria-busy={operation.busy}>
    {operation.busy ? <p><LoaderCircle size={16} aria-hidden="true" />{t(`ui.feedback.${operation.phase === 'checking' ? 'checking' : 'sending'}`)}</p> : operation.error ? <p role="alert">{t(`ui.feedback.${operation.error}`)}</p> : null}
    {!operation.busy && operation.pending ? <button type="button" className="feedback-link" onClick={() => void operation.check()}><RefreshCw size={16} aria-hidden="true" />{t('ui.feedback.checkResult')}</button> : null}
    {operation.phase === 'retry' ? <button type="button" className="ui-button ui-button-secondary" onClick={() => void operation.retry()}>{t('ui.feedback.retrySame')}</button> : null}
    {operation.phase === 'conflict' && reviewLatest ? <button type="button" className="feedback-link" onClick={reviewLatest}>{t('ui.feedback.viewLatest')}</button> : null}
    {operation.last && !operation.error ? <p role="status">{t('ui.feedback.saved')}</p> : null}
  </div>
}
