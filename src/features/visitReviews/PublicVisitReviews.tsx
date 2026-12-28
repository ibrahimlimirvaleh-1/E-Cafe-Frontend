import { useTranslation } from 'react-i18next'
import { useAuth } from '../../shared/auth/AuthContext'
import { useReviewScope } from '../restaurantReviews/useReviewScope'
import type { ReviewScope } from '../restaurantReviews/types/ReviewScope'
import type { PublicReviewPage } from '../restaurantReviews/types/PublicReviewPage'
import type { PublicReview } from '../restaurantReviews/types/PublicReview'
import { ReviewsList } from '../restaurantReviews/ReviewsList'
import { useReviewPages } from '../restaurantReviews/useReviewPages'
import { useReviewReactions } from '../restaurantReviews/useReviewReactions'
import { usePublicReviewRefresh } from '../restaurantReviews/usePublicReviewRefresh'
import { VisitReviewFeed } from './VisitReviewFeed'
import { VisitFeedbackOperationStatus } from './VisitFeedbackOperationStatus'
import { useVisitFeedbackOperation, visitFeedbackChannel } from './useVisitFeedbackOperation'
import { visitFeedbackApi } from './visitFeedbackApi'
import { Button } from '../../shared/ui/Button'

export function PublicVisitReviews({ restaurantId, itemId = null }: { restaurantId: number; itemId?: number | null }) {
  const { scopeRevision } = useAuth(), { i18n } = useTranslation(), scope = useReviewScope(restaurantId, 'customer')
  const key = `${restaurantId}:${itemId ?? 'service'}:${scopeRevision}:${i18n.resolvedLanguage}:${scope?.key ?? 'public'}`
  return scope ? <CustomerFeed key={key} scope={scope} itemId={itemId} /> : <ReadonlyFeed key={key} rid={restaurantId} itemId={itemId} />
}

function usePublicFeed(rid: number, itemId: number | null) {
  return useReviewPages((signal, beforeId?: number) => visitFeedbackApi.publicPage(rid, itemId, signal, beforeId), (review: PublicReview) => review.id)
}

function displayPage(page: PublicReviewPage | null): PublicReviewPage | null {
  // The established read-only stars show one decimal; the original score stays on the server and in edit state.
  return page && { ...page, items: page.items.map(row => ({ ...row, rating: Number(row.rating.toFixed(1)) })) }
}

function ReadonlyFeed({ rid, itemId }: { rid: number; itemId: number | null }) {
  const { t } = useTranslation(), feed = usePublicFeed(rid, itemId)
  usePublicReviewRefresh(rid, feed.reload, false, visitFeedbackChannel)
  return <VisitReviewFeed title={t(itemId === null ? 'ui.visitReviews.service' : 'ui.visitReviews.food')} summary={feed.error ? undefined : feed.data?.summary}>
    <ReviewsList {...feed} data={displayPage(feed.data)} more={() => void feed.more().catch(() => {})} retry={() => void feed.reload().catch(() => {})} />
  </VisitReviewFeed>
}

function CustomerFeed({ scope, itemId }: { scope: ReviewScope; itemId: number | null }) {
  const { t } = useTranslation(), rid = scope.restaurantId, feed = usePublicFeed(rid, itemId)
  const reactions = useReviewReactions(scope, feed.data, visitFeedbackApi.reactions)
  async function refresh(signal?: AbortSignal, reviewId?: number) {
    if (signal && reviewId && await reactions.refreshOne(reviewId, signal)) return
    const page = await feed.reload(signal)
    await reactions.load(page, signal)
  }
  const operation = useVisitFeedbackOperation(scope, `like:${itemId ?? 'service'}`, i => i.kind === 'like',
    (signal, i) => refresh(signal, i.kind === 'like' ? i.reviewId : undefined))
  usePublicReviewRefresh(rid, refresh, operation.busy, visitFeedbackChannel)
  return <VisitReviewFeed title={t(itemId === null ? 'ui.visitReviews.service' : 'ui.visitReviews.food')} summary={feed.error ? undefined : feed.data?.summary}>
    <VisitFeedbackOperationStatus operation={operation} onReload={async () => { await refresh(); operation.acceptLatest() }} />
    {reactions.error ? <p role="alert" className="reviews-error">{t('ui.restaurantReviews.reactionsFailed')} <Button type="button" variant="ghost" disabled={operation.busy} onClick={reactions.retry}>{t('ui.restaurantReviews.retry')}</Button></p> : null}
    <ReviewsList {...feed} data={displayPage(feed.data)} more={() => void feed.more().catch(() => {})}
      retry={() => void refresh().catch(() => {})} reactions={reactions.data} locked={operation.locked}
      like={row => {
        const reaction = reactions.get(row.id)
        if (!feed.loading && reaction?.canLike) operation.start(rid, {
          kind: 'like', reviewId: row.id, expectedVersion: reaction.version, liked: !reaction.liked,
        })
      }} />
  </VisitReviewFeed>
}
