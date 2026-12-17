import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { reviewApi } from './reviewApi'
import { useReviewRead } from './useReviewRead'
import { useReviewOperation } from './useReviewOperation'
import { ReviewOperationStatus } from './ReviewOperationStatus'
import { ReviewCard } from './ReviewCard'
import { ReviewsReadState } from './ReviewsReadState'
import type { ReviewScope } from './types/ReviewScope'
import type { ManagerReview } from './types/ManagerReview'

export function ManagerReviewEditor({ scope, reviewId, refreshList, onLocked }: { scope: ReviewScope; reviewId: number; refreshList: (signal: AbortSignal) => Promise<unknown>; onLocked: (locked: boolean) => void }) {
  const { t } = useTranslation(), id = useId(), cache = useRef<ManagerReview | null>(null)
  const current = useReviewRead(async signal => (await reviewApi.manager(scope.restaurantId, signal, reviewId === 2147483647 ? undefined : reviewId + 1)).items.find(row => row.review.id === reviewId) ?? null)
  if (current.data) cache.current = current.data
  const row = current.loading ? cache.current : current.data
  const [action, setAction] = useState<'reply' | 'deleteReply' | 'report' | null>(null), [draft, setDraft] = useState(''), [version, setVersion] = useState(0), [latest, setLatest] = useState(false)
  const operation = useReviewOperation(scope, async signal => { await Promise.all([current.reload(signal), refreshList(signal)]) })
  const handled = useRef<string | null>(null)
  useEffect(() => { onLocked(operation.locked || operation.busy); return () => onLocked(false) }, [operation.locked, operation.busy])
  useEffect(() => {
    const last = operation.last
    if (last && handled.current !== last.receipt.requestId) { handled.current = last.receipt.requestId; setAction(null); setDraft(''); setLatest(false) }
  }, [operation.last])
  const unavailable = current.loading || current.error || !current.data || operation.locked || operation.busy
  function begin(next: 'reply' | 'deleteReply' | 'report') { if (!row) return; setAction(next); setDraft(next === 'reply' ? row.review.reply?.body || '' : ''); setVersion(row.replyVersion); setLatest(false) }
  return <section className="reviews-editor" aria-busy={current.loading}>
    <h2>{t('ui.restaurantReviews.managerActions')}</h2>
    {current.error ? <ReviewsReadState state="error" retry={() => void current.reload().catch(() => {})} /> : current.loading && !row ? <ReviewsReadState state="loading" /> : null}
    {!current.loading && !current.error && !current.data ? <p role="status">{t('ui.restaurantReviews.noLongerVisible')}</p> : null}
    {row ? <><ReviewCard authorName={row.review.authorName} rating={row.review.rating} text={row.review.comment} createdAt={row.review.createdAt} edited={Boolean(row.review.editedAt)} likeCount={row.review.likeCount} liked={false} reply={row.review.reply ? { text: row.review.reply.body, edited: row.review.reply.isEdited } : null} />
      {!row.canReply ? <p className="reviews-muted">{t('ui.restaurantReviews.otherManagerReply')}</p> : null}
      <div className="reviews-actions">
        <Button type="button" variant="secondary" disabled={unavailable || !row.canReply} onClick={() => begin('reply')}>{t(row.review.reply ? 'ui.restaurantReviews.editReply' : 'ui.restaurantReviews.reply')}</Button>
        {row.review.reply ? <Button type="button" variant="ghost" disabled={unavailable || !row.canReply} onClick={() => begin('deleteReply')}>{t('ui.restaurantReviews.deleteReply')}</Button> : null}
        <Button type="button" variant="ghost" disabled={unavailable} onClick={() => begin('report')}>{t('ui.restaurantReviews.report')}</Button>
      </div>
      {action ? <form className="reviews-staff-form" onSubmit={event => { event.preventDefault(); if (unavailable || action !== 'report' && !row.canReply) return; operation.start({ kind: action, restaurantId: scope.restaurantId, targetId: reviewId, ...(action === 'report' ? { reason: draft } : { expectedVersion: version, ...(action === 'reply' ? { body: draft } : {}) }) }) }}>
        {action === 'deleteReply' ? <p>{t('ui.restaurantReviews.deleteReplyConfirm')}</p> : <><label htmlFor={`${id}-text`}>{t(action === 'report' ? 'ui.restaurantReviews.reportReason' : 'ui.restaurantReviews.reply')}</label><textarea id={`${id}-text`} value={draft} required disabled={operation.busy || operation.locked} onChange={event => setDraft(event.target.value)} /></>}
        {action === 'report' ? <p className="reviews-muted">{t('ui.restaurantReviews.reportHint')}</p> : null}
        <div className="reviews-actions"><Button type="submit" disabled={unavailable || action !== 'report' && !row.canReply || action !== 'deleteReply' && !draft.trim()}>{t(action === 'deleteReply' ? 'ui.restaurantReviews.deleteYes' : 'ui.restaurantReviews.save')}</Button><Button type="button" variant="ghost" disabled={operation.busy || operation.locked} onClick={() => setAction(null)}>{t('ui.restaurantReviews.cancel')}</Button></div>
      </form> : null}
      {operation.phase === 'conflict' ? <div className="reviews-draft-comparison"><p>{t('ui.restaurantReviews.draftKept')}</p><Button type="button" variant="secondary" onClick={() => void current.reload().then(() => setLatest(true)).catch(() => {})}>{t('ui.restaurantReviews.viewLatest')}</Button>{latest ? <><h3>{t('ui.restaurantReviews.latestSaved')}</h3><p>{current.data?.review.reply?.body || t('ui.restaurantReviews.noReply')}</p><Button type="button" disabled={current.loading || current.error || !current.data} onClick={() => { if (current.data) setVersion(current.data.replyVersion); operation.acceptLatest(); setLatest(false) }}>{t('ui.restaurantReviews.useLatestVersion')}</Button></> : null}</div> : null}
    </> : null}
    {operation.phase === 'conflict' && !current.loading && !current.error && !current.data ? <Button type="button" variant="secondary" onClick={() => { operation.acceptLatest(); setLatest(false) }}>{t('ui.restaurantReviews.confirm')}</Button> : null}
    <ReviewOperationStatus operation={operation} />
  </section>
}
