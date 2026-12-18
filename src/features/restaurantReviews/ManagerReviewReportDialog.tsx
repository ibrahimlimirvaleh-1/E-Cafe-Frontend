import { useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { ReviewDialog } from './ReviewDialog'
import { ReviewOperationStatus } from './ReviewOperationStatus'
import { formatReviewRating } from './reviewRating'
import type { useManagerReviewEditor } from './useManagerReviewEditor'

export function ManagerReviewReportDialog({ editor }: { editor: ReturnType<typeof useManagerReviewEditor> }) {
  const { t, i18n } = useTranslation(), id = useId(), row = editor.row, reason = useRef<HTMLTextAreaElement>(null)
  const operation = editor.operation
  useEffect(() => { if (editor.reportOpen && editor.available && !operation.locked) reason.current?.focus() }, [editor.reportOpen, editor.available, operation.locked])
  if (!editor.reportOpen || editor.action !== 'report' || !row?.manager || editor.missing || editor.readError) return null
  return <ReviewDialog title={t('ui.restaurantReviews.report')} context={`${row.review.authorName} · ${formatReviewRating(row.review.rating, i18n.resolvedLanguage)} / 5`} busy={operation.busy} onClose={() => editor.setReportOpen(false)} returnFocus={() => (document.querySelector<HTMLElement>(`[data-manager-review="${editor.targetId}"] .manager-report-entry`) || document.querySelector<HTMLElement>('[data-manager-recovery]'))?.focus()}>
    <form className="reviews-staff-form manager-report-form" onSubmit={event => { event.preventDefault(); editor.submit() }}>
      <label htmlFor={`${id}-reason`}>{t('ui.restaurantReviews.reportReason')}</label><textarea ref={reason} id={`${id}-reason`} value={editor.draft} required disabled={!editor.available || operation.locked || operation.busy} onChange={event => editor.setDraft(event.target.value)} />
      <p className="reviews-muted">{t('ui.restaurantReviews.reportPrivate')}</p><p className="reviews-muted">{t('ui.restaurantReviews.reportHint')}</p>
      {editor.statusTarget === editor.targetId ? <ReviewOperationStatus operation={operation} allowRetry={editor.available} /> : null}
      <footer className="reviews-actions review-dialog-footer"><Button type="button" variant="secondary" disabled={operation.busy} onClick={() => editor.setReportOpen(false)}>{t('ui.common.close')}</Button><Button type="submit" disabled={!editor.available || operation.busy || operation.locked || !editor.draft.trim()}>{t('ui.restaurantReviews.sendReport')}</Button></footer>
    </form>
  </ReviewDialog>
}
