import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { ReviewDialog } from '../restaurantReviews/ReviewDialog'

export function VisitReviewReasonDialog({ title, context, label, action, reason, setReason, onSubmit, onClose, busy, locked, limit, children, fallbackFocus }: {
  title: string; context: string; label: string; action: string; reason: string; setReason: (value: string) => void
  onSubmit: () => void; onClose: () => void; busy: boolean; locked: boolean; limit?: number; children?: ReactNode; fallbackFocus: () => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const disabled = busy || locked || !reason.trim()
  return <ReviewDialog title={title} context={context} busy={busy} onClose={onClose} fallbackFocus={fallbackFocus}>
    <form className="review-composer" aria-busy={busy} onSubmit={event => {
      event.preventDefault()
      if (!disabled) onSubmit()
    }}>
      <label htmlFor={id}>{label}</label>
      <textarea id={id} value={reason} onChange={event => setReason(event.target.value)} disabled={busy || locked} maxLength={limit} required />
      {children}
      <footer className="reviews-actions review-dialog-footer">
        <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>{t('ui.common.close')}</Button>
        <Button type="submit" disabled={disabled}>{action}</Button>
      </footer>
    </form>
  </ReviewDialog>
}
