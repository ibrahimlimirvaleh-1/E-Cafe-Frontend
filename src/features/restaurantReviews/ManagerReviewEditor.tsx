import { useEffect, useId, useRef } from 'react'
import { Flag, MessageSquare, MoreHorizontal, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { ReviewOperationStatus } from './ReviewOperationStatus'
import type { useManagerReviewEditor } from './useManagerReviewEditor'
import type { ManagerProfileReview } from './types/ManagerProfileReview'

export function ManagerReviewEditor({ item, editor }: { item: ManagerProfileReview; editor: ReturnType<typeof useManagerReviewEditor> }) {
  const { t } = useTranslation(), id = useId(), region = useRef<HTMLDivElement>(null)
  const selected = editor.targetId === item.review.id, row = selected ? editor.row : item
  const operation = editor.operation, locked = operation.locked || operation.busy
  const current = selected && editor.available && Boolean(item.manager)
  const canReply = Boolean(row?.manager?.canReply), action = selected ? editor.action : null
  const disabled = locked || !item.manager || selected && (editor.reading || editor.readError || editor.missing)
  const inline = action === 'reply' || action === 'deleteReply'
  const lastRequest = operation.last?.receipt.requestId
  useEffect(() => {
    if (selected && !action && lastRequest && operation.last?.receipt.reviewId === item.review.id) region.current?.querySelector<HTMLButtonElement>('.manager-reply-entry,.manager-report-entry')?.focus()
  }, [lastRequest, action])
  useEffect(() => { if (selected && inline && current && canReply) region.current?.querySelector<HTMLElement>('.manager-inline-reply textarea,.manager-inline-reply button')?.focus() }, [selected, action, current, canReply])
  function cancel() { editor.cancel(); region.current?.querySelector<HTMLButtonElement>('.manager-reply-entry')?.focus() }
  return <div className="manager-review-actions" ref={region}>
    <div className="reviews-actions manager-review-toolbar">
      {canReply ? <Button type="button" variant="ghost" className="manager-reply-entry" disabled={disabled} onClick={() => editor.begin('reply', item)}><MessageSquare size={16} aria-hidden="true" />{t(row?.review.reply ? 'ui.restaurantReviews.editReply' : 'ui.restaurantReviews.reply')}</Button> : row?.manager ? <span className="reviews-muted">{t('ui.restaurantReviews.otherManagerReply')}</span> : null}
      {canReply && row?.review.reply ? <details className="reviews-own-menu"><summary aria-label={t('ui.restaurantReviews.deleteReply')}><MoreHorizontal size={18} aria-hidden="true" /></summary><div><Button type="button" variant="ghost" disabled={disabled} onClick={() => editor.begin('deleteReply', item)}><Trash2 size={15} aria-hidden="true" />{t('ui.restaurantReviews.deleteReply')}</Button></div></details> : null}
      <Button type="button" variant="ghost" className="manager-report-entry" disabled={disabled} onClick={() => editor.begin('report', item)}><Flag size={15} aria-hidden="true" />{t('ui.restaurantReviews.reportAction')}</Button>
    </div>
    {selected && editor.reading ? <p className="reviews-muted" role="status">{t('ui.restaurantReviews.loading')}</p> : null}
    {selected && editor.readError ? <p className="reviews-error" role="alert">{t('ui.restaurantReviews.managementReadFailed')} <Button type="button" variant="ghost" disabled={operation.busy} onClick={() => void editor.viewLatest().catch(() => {})}>{t('ui.restaurantReviews.retry')}</Button></p> : null}
    {inline && current && canReply ? <form className="reviews-staff-form manager-inline-reply" onSubmit={event => { event.preventDefault(); editor.submit() }}>
      {action === 'deleteReply' ? <><strong>{t('ui.restaurantReviews.deleteReplyConfirm')}</strong><p>{t('ui.restaurantReviews.deleteReplyHint')}</p></> : <><label htmlFor={`${id}-reply`}>{t('ui.restaurantReviews.replyEditorTitle')}</label><textarea id={`${id}-reply`} value={editor.draft} required disabled={locked} onChange={event => editor.setDraft(event.target.value)} /><p className="reviews-muted">{t('ui.restaurantReviews.publicReplyHint')}</p></>}
      <div className="reviews-actions"><Button type="submit" disabled={disabled || !editor.canWrite || action !== 'deleteReply' && !editor.draft.trim()}>{t(action === 'deleteReply' ? 'ui.restaurantReviews.deleteYes' : 'ui.restaurantReviews.save')}</Button><Button type="button" variant="ghost" disabled={locked} onClick={cancel}>{t('ui.restaurantReviews.cancel')}</Button></div>
    </form> : null}
    {selected && action === 'report' && !editor.reportOpen && editor.available ? <Button type="button" variant="secondary" disabled={operation.busy} onClick={editor.resumeReport}>{t('ui.restaurantReviews.resumeReport')}</Button> : null}
    {selected && operation.phase === 'conflict' ? <div className="reviews-draft-comparison"><p>{t('ui.restaurantReviews.draftKept')}</p><Button type="button" variant="secondary" disabled={operation.busy || editor.reading} onClick={() => void editor.viewLatest().catch(() => {})}>{t('ui.restaurantReviews.viewLatest')}</Button>
      {editor.latest && editor.row?.manager ? <><h4>{t('ui.restaurantReviews.latestSaved')}</h4><p>{editor.row.manager.review.reply?.body || t('ui.restaurantReviews.noReply')}</p><Button type="button" disabled={!editor.available || operation.busy} onClick={editor.acceptLatest}>{t('ui.restaurantReviews.useLatestVersion')}</Button></> : null}
    </div> : null}
    {selected && editor.statusTarget === item.review.id && !editor.reportOpen ? operation.last?.intent.kind === 'report' && !action && !operation.error ? <div className="reviews-operation-status" role="status"><p>{t('ui.restaurantReviews.reportSaved')}</p><p>{t('ui.restaurantReviews.reportNoHide')}</p></div> : <ReviewOperationStatus operation={operation} allowRetry={editor.canWrite && current} /> : null}
  </div>
}
