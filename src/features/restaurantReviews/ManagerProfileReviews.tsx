import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { reviewApi } from './reviewApi'
import { useReviewPages } from './useReviewPages'
import { useReviewReactions } from './useReviewReactions'
import { usePublicReviewRefresh } from './usePublicReviewRefresh'
import { useManagerReviewEditor } from './useManagerReviewEditor'
import { ManagerReviewEditor } from './ManagerReviewEditor'
import { ManagerReviewReportDialog } from './ManagerReviewReportDialog'
import { ReviewCard } from './ReviewCard'
import { ReviewOperationStatus } from './ReviewOperationStatus'
import { ReviewSummary } from './ReviewSummary'
import { ReviewsReadState } from './ReviewsReadState'
import type { PublicReview } from './types/PublicReview'
import type { PublicReviewPage } from './types/PublicReviewPage'
import type { ManagerReview } from './types/ManagerReview'
import type { ManagerProfileReview } from './types/ManagerProfileReview'
import type { ReviewPage } from './types/ReviewPage'
import type { ReviewSummaryData } from './types/ReviewSummaryData'
import type { ReviewScope } from './types/ReviewScope'

export function ManagerProfileReviews({ scope, onSummary }: { scope: ReviewScope; onSummary?: (summary: ReviewSummaryData | null) => void }) {
  const { t } = useTranslation(), [params] = useSearchParams(), rawId = params.get('reviewId') || ''
  const initialId = /^[1-9]\d*$/.test(rawId) && Number(rawId) <= 2147483647 ? Number(rawId) : 0
  const feed = useReviewPages<PublicReview, number, PublicReviewPage>((signal, cursor) => reviewApi.publicPage(scope.restaurantId, signal, cursor), row => row.id)
  const management = useReviewPages<ManagerReview, number, ReviewPage<ManagerReview>>((signal, cursor) => reviewApi.manager(scope.restaurantId, signal, cursor), row => row.review.id)
  const reactions = useReviewReactions(scope, feed.data)
  const editor = useManagerReviewEditor(scope, async signal => {
    const [page, privatePage] = await Promise.all([feed.reload(signal), management.reload(signal)])
    return { ...page, items: page.items.map(review => ({ review, manager: privatePage.items.find(row => row.review.id === review.id) ?? null })), managementError: false }
  }, initialId)
  const operation = editor.operation
  usePublicReviewRefresh(scope.restaurantId, () => editor.refresh(), operation.busy)
  useEffect(() => { onSummary?.(!feed.loading && !feed.error ? feed.data?.summary ?? null : null) }, [feed.data, feed.loading, feed.error])
  const items: ManagerProfileReview[] = (feed.data?.items ?? []).filter(review => review.id !== editor.targetId || !editor.missing).map(review => ({ review, manager: management.loading || management.error ? null : management.data?.items.find(row => row.review.id === review.id) ?? null }))
  if (editor.row && !feed.loading && !feed.error && !management.error && !editor.readError && !editor.missing && !items.some(row => row.review.id === editor.targetId)) items.unshift(editor.row)
  const targetVisible = items.some(row => row.review.id === editor.targetId && row.manager)
  return <div className="reviews-public-layout reviews-manager-profile">
    <ReviewSummary average={feed.loading || feed.error ? null : feed.data?.summary.average ?? null} count={feed.loading || feed.error ? null : feed.data?.summary.count ?? null} />
    {management.error ? <p className="reviews-error" role="alert">{t('ui.restaurantReviews.managementReadFailed')} <Button type="button" variant="ghost" disabled={operation.busy} onClick={() => void editor.refresh().catch(() => {})}>{t('ui.restaurantReviews.retry')}</Button></p> : null}
    {management.loading ? <p className="reviews-muted" role="status">{t('ui.restaurantReviews.loading')}</p> : null}
    {!feed.data ? <ReviewsReadState state={feed.error ? 'error' : 'loading'} retry={() => void editor.refresh().catch(() => {})} /> : <section className="reviews-public-list" aria-label={t('ui.restaurantReviews.publicList')} aria-busy={feed.loading}>
      {feed.error ? <ReviewsReadState state="error" retry={() => void editor.refresh().catch(() => {})} /> : null}
      {!items.length && !feed.loading ? <ReviewsReadState state="empty" /> : null}
      {items.map(item => <div key={item.review.id} data-manager-review={item.review.id}><ReviewCard authorName={item.review.authorName} rating={item.review.rating} text={item.review.comment} createdAt={item.review.createdAt} edited={Boolean(item.review.editedAt)} likeCount={reactions.data?.find(row => row.reviewId === item.review.id)?.likeCount ?? item.review.likeCount} liked={false} reply={item.review.reply ? { text: item.review.reply.body, edited: item.review.reply.isEdited } : null}>
        {item.manager ? <ManagerReviewEditor item={item} editor={editor} /> : null}
      </ReviewCard></div>)}
      {feed.data.nextBeforeId ? <div className="reviews-more"><Button type="button" variant="secondary" disabled={feed.loading || management.loading || operation.locked || operation.busy} onClick={() => void Promise.all([feed.more(), management.more()]).catch(() => {})}>{t('ui.restaurantReviews.more')}</Button></div> : null}
    </section>}
    {!targetVisible ? <div data-manager-recovery tabIndex={-1}>{!editor.reportOpen ? <ReviewOperationStatus operation={operation} allowRetry={false} /> : null}{editor.missing ? <p className="reviews-muted" role="status">{t('ui.restaurantReviews.noLongerVisible')}</p> : null}{operation.phase === 'conflict' ? <Button type="button" variant="secondary" onClick={editor.acknowledgeMissing}>{t('ui.restaurantReviews.confirm')}</Button> : null}</div> : null}
    <ManagerReviewReportDialog editor={editor} />
  </div>
}
