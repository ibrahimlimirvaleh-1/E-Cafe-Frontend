import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { LogIn } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { reviewApi } from './reviewApi'
import { useReviewPages } from './useReviewPages'
import { usePublicReviewRefresh } from './usePublicReviewRefresh'
import { useReviewOperation } from './useReviewOperation'
import { useReviewReactions } from './useReviewReactions'
import { ReviewOperationStatus } from './ReviewOperationStatus'
import { ReviewSummary } from './ReviewSummary'
import { ReviewsList } from './ReviewsList'
import type { PublicReview } from './types/PublicReview'
import type { PublicReviewPage } from './types/PublicReviewPage'
import type { ReviewSummaryData } from './types/ReviewSummaryData'
import type { ReviewScope } from './types/ReviewScope'
import type { ReviewIntent } from './types/ReviewIntent'

export function ReadonlyRestaurantReviews({ restaurantId, guest, scope, onSummary }: { restaurantId: number; guest: boolean; scope: ReviewScope | null; onSummary?: (summary: ReviewSummaryData | null) => void }) {
  const { t } = useTranslation(), navigate = useNavigate()
  const feed = useReviewPages<PublicReview, number, PublicReviewPage>((signal, cursor) => reviewApi.publicPage(restaurantId, signal, cursor), row => row.id)
  const reactions = useReviewReactions(scope, feed.data)
  async function refresh(signal?: AbortSignal, intent?: ReviewIntent) {
    if (intent?.kind === 'like' && signal && await reactions.refreshOne(intent.targetId, signal)) return
    const page = await feed.reload(signal)
    if (scope) await reactions.load(page, signal)
  }
  const operation = useReviewOperation(scope, refresh)
  usePublicReviewRefresh(restaurantId, refresh, operation.busy)
  useEffect(() => { onSummary?.(!feed.loading && !feed.error ? feed.data?.summary ?? null : null) }, [feed.data, feed.loading, feed.error])
  const login = () => navigate('/login', { state: { from: `/restaurants/${restaurantId}#restaurant-reviews` } })
  return <div className="reviews-columns reviews-public-layout"><aside><ReviewSummary average={feed.loading || feed.error ? null : feed.data?.summary.average ?? null} count={feed.loading || feed.error ? null : feed.data?.summary.count ?? null} />
    {guest ? <div className="reviews-visit-panel"><Button type="button" onClick={login}><LogIn size={16} aria-hidden="true" />{t('ui.restaurantReviews.login')}</Button></div> : null}
    {scope ? <ReviewOperationStatus operation={operation} /> : null}
    {operation.phase === 'conflict' ? <Button type="button" variant="secondary" onClick={() => void refresh().then(operation.acceptLatest).catch(() => {})}>{t('ui.restaurantReviews.viewLatest')}</Button> : null}
  </aside><div>
    {reactions.error ? <div className="reviews-error" role="alert">{t('ui.restaurantReviews.reactionsFailed')} <Button type="button" variant="ghost" disabled={operation.busy} onClick={reactions.retry}>{t('ui.restaurantReviews.retry')}</Button></div> : null}
    <ReviewsList {...feed} retry={() => void refresh().catch(() => {})} more={() => void feed.more().catch(() => {})} reactions={reactions.data} locked={operation.locked || operation.busy}
      like={scope ? row => { const reaction = reactions.get(row.id); if (!feed.loading && reaction?.canLike) operation.start({ kind: 'like', restaurantId, targetId: row.id, expectedVersion: reaction.version, liked: !reaction.liked }) } : undefined} />
  </div></div>
}
