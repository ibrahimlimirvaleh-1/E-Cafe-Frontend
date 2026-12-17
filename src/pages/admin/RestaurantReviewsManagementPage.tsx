import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { useReviewScope } from '../../features/restaurantReviews/useReviewScope'
import { reviewApi } from '../../features/restaurantReviews/reviewApi'
import { useReviewPages } from '../../features/restaurantReviews/useReviewPages'
import { ReviewsReadState } from '../../features/restaurantReviews/ReviewsReadState'
import { ReviewStars } from '../../features/restaurantReviews/ReviewStars'
import { ManagerReviewEditor } from '../../features/restaurantReviews/ManagerReviewEditor'
import type { ReviewScope } from '../../features/restaurantReviews/types/ReviewScope'
import type { ManagerReview } from '../../features/restaurantReviews/types/ManagerReview'
import type { ReviewPage } from '../../features/restaurantReviews/types/ReviewPage'
import '../../features/restaurantReviews/restaurant-reviews.css'

export function RestaurantReviewsManagementPage() {
  const { restaurantId = '' } = useParams(), scope = useReviewScope(Number(restaurantId), 'manager'), { t, i18n } = useTranslation()
  return <main className="admin-page restaurant-reviews">{scope ? <ManagerReviews key={`${scope.key}:${i18n.resolvedLanguage}`} scope={scope} /> : <p role="alert">{t('ui.restaurantReviews.denied')}</p>}</main>
}
function ManagerReviews({ scope }: { scope: ReviewScope }) {
  const { t } = useTranslation(), [params, setParams] = useSearchParams(), [locked, setLocked] = useState(false)
  const raw = params.get('reviewId') || '', selected = /^[1-9]\d*$/.test(raw) && Number(raw) <= 2147483647 ? Number(raw) : 0
  const feed = useReviewPages<ManagerReview, number, ReviewPage<ManagerReview>>((signal, cursor) => reviewApi.manager(scope.restaurantId, signal, cursor), row => row.review.id)
  return <><h1>{t('ui.restaurantReviews.manage')}</h1><div className="reviews-management-layout"><div className="reviews-management-list" role="region" aria-label={t('ui.restaurantReviews.publicList')} tabIndex={0}>
    {feed.loading && !feed.data ? <ReviewsReadState state="loading" /> : null}
    {feed.error ? <ReviewsReadState state="error" retry={() => void feed.reload().catch(() => {})} /> : null}
    {!feed.loading && !feed.error && !feed.data?.items.length ? <ReviewsReadState state="empty" /> : null}
    <ul className="reviews-selection-list">{feed.data?.items.map(row => <li key={row.review.id}><button type="button" aria-pressed={selected === row.review.id} disabled={locked} onClick={() => setParams({ reviewId: String(row.review.id) })}><strong>{row.review.authorName}</strong><ReviewStars rating={row.review.rating} /><span>{row.review.comment || t('ui.restaurantReviews.starsOnly')}</span></button></li>)}</ul>
    {feed.data?.nextBeforeId ? <Button type="button" variant="secondary" disabled={locked || feed.loading} onClick={() => void feed.more().catch(() => {})}>{t('ui.restaurantReviews.more')}</Button> : null}
  </div>{selected ? <ManagerReviewEditor key={selected} scope={scope} reviewId={selected} refreshList={signal => feed.reload(signal)} onLocked={setLocked} /> : <p className="reviews-muted">{t('ui.restaurantReviews.selectReview')}</p>}</div></>
}
