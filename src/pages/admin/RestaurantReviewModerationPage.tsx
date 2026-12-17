import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { useReviewScope } from '../../features/restaurantReviews/useReviewScope'
import { reviewApi } from '../../features/restaurantReviews/reviewApi'
import { useReviewPages } from '../../features/restaurantReviews/useReviewPages'
import { ReviewsReadState } from '../../features/restaurantReviews/ReviewsReadState'
import { ModerationReviewEditor } from '../../features/restaurantReviews/ModerationReviewEditor'
import type { ModerationReview } from '../../features/restaurantReviews/types/ModerationReview'
import type { ReviewPage } from '../../features/restaurantReviews/types/ReviewPage'
import '../../features/restaurantReviews/restaurant-reviews.css'

const positiveId = (value: string | null) => value && /^[1-9]\d*$/.test(value) && Number(value) <= 2147483647 ? Number(value) : 0
export function RestaurantReviewModerationPage() {
  const { t, i18n } = useTranslation(), scope = useReviewScope(1, 'admin')
  return <main className="admin-page restaurant-reviews">{scope ? <ModerationReviews key={`${scope.key}:${i18n.resolvedLanguage}`} /> : <p role="alert">{t('ui.restaurantReviews.denied')}</p>}</main>
}
function ModerationReviews() {
  const { t } = useTranslation(), [params, setParams] = useSearchParams(), [locked, setLocked] = useState(false)
  const selected = positiveId(params.get('visitId')), rid = positiveId(params.get('restaurantId')), scope = useReviewScope(rid || 1, 'admin')
  const feed = useReviewPages<ModerationReview, number, ReviewPage<ModerationReview>>((signal, cursor) => reviewApi.moderation(signal, undefined, cursor), row => row.visitId)
  return <><h1>{t('ui.restaurantReviews.moderation')}</h1><div className="reviews-management-layout"><div className="reviews-management-list" role="region" aria-label={t('ui.restaurantReviews.publicList')} tabIndex={0}>
    {feed.loading && !feed.data ? <ReviewsReadState state="loading" /> : null}{feed.error ? <ReviewsReadState state="error" retry={() => void feed.reload().catch(() => {})} /> : null}
    {!feed.loading && !feed.error && !feed.data?.items.length ? <ReviewsReadState state="empty" /> : null}
    <ul className="reviews-selection-list">{feed.data?.items.map(row => <li key={row.visitId}><button type="button" aria-pressed={selected === row.visitId} disabled={locked} onClick={() => setParams({ visitId: String(row.visitId), restaurantId: String(row.restaurantId) })}><strong>{row.review?.authorName || t('ui.restaurantReviews.authorDeleted')}</strong><span>{row.review?.comment || t('ui.restaurantReviews.starsOnly')}</span><small>{t(row.isRestricted ? 'ui.restaurantReviews.hidden' : 'ui.restaurantReviews.visible')} · {t('ui.restaurantReviews.reportCount', { count: row.reportCount })}</small></button></li>)}</ul>
    {feed.data?.nextBeforeId ? <Button type="button" variant="secondary" disabled={locked || feed.loading} onClick={() => void feed.more().catch(() => {})}>{t('ui.restaurantReviews.more')}</Button> : null}
  </div>{selected && rid && scope ? <ModerationReviewEditor key={`${rid}:${selected}`} scope={scope} visitId={selected} refreshList={signal => feed.reload(signal)} onLocked={setLocked} /> : <p className="reviews-muted">{t('ui.restaurantReviews.selectReview')}</p>}</div></>
}
