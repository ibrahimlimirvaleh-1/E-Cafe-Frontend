import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { ReviewStars } from '../restaurantReviews/ReviewStars'
import type { ReviewSummaryData } from '../restaurantReviews/types/ReviewSummaryData'
import '../restaurantReviews/restaurant-reviews.css'
import './visit-reviews.css'

export function VisitReviewFeed({ title, summary, children }: { title: string; summary?: ReviewSummaryData; children: ReactNode }) {
  const { t } = useTranslation()
  const id = useId()
  return <section className="restaurant-reviews visit-review-feed" aria-labelledby={id}>
    <h2 id={id}>{title}</h2>
    {summary ? <div className="reviews-summary">
      {summary.count > 0 && summary.average !== null ? <div className="reviews-summary-score">
        <ReviewStars rating={summary.average} /><span>{t('ui.restaurantReviews.ratings', { count: summary.count })}</span>
      </div> : <p className="reviews-muted">{t(summary.count === 0 ? 'ui.restaurantReviews.noRatings' : 'ui.restaurantReviews.ratingUnavailable')}</p>}
    </div> : null}
    {children}
  </section>
}
