import { ConciergeBell, Utensils } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '../../shared/ui/Badge'
import { Button } from '../../shared/ui/Button'
import { ReviewStars } from '../restaurantReviews/ReviewStars'
import type { VisitReviewTargetCardProps } from './types/VisitReviewTargetCardProps'
import '../restaurantReviews/restaurant-reviews.css'
import './visit-reviews.css'

export function VisitReviewTargetCard({ id, title, kind, review, awaitingAdminReview, onAdd, onEdit, onDelete, disabled }: VisitReviewTargetCardProps) {
  const { t } = useTranslation()
  const Icon = kind === 'service' ? ConciergeBell : Utensils
  const addLabel = t(kind === 'service' ? 'ui.visitReviews.rateService' : 'ui.visitReviews.rateFood')
  return <article id={id} className={`restaurant-reviews visit-review-target visit-review-target--${kind}`}>
    <span className="visit-review-target-icon"><Icon aria-hidden="true" size={20} /></span>
    <div className="visit-review-target-content">
      <h3>{title}</h3>
      {awaitingAdminReview
        ? <Badge tone="warning">{t('ui.visitReviews.awaitingModeration')}</Badge>
        : review && review.visibility.toLowerCase() === 'hidden'
          ? <Badge tone="neutral">{t('ui.restaurantReviews.hidden')}</Badge>
          : null}
      {review ? <div className="visit-review-saved">
        <ReviewStars rating={Number(review.rating.toFixed(1))} />
        {review.comment ? <p>{review.comment}</p> : null}
      </div> : null}
      {onAdd || onEdit || onDelete ? <div className="reviews-actions">
        {onAdd ? <Button type="button" onClick={event => onAdd(event.currentTarget)} disabled={disabled} aria-label={`${addLabel}: ${title}`}>{addLabel}</Button> : null}
        {onEdit ? <Button type="button" variant="secondary" onClick={event => onEdit(event.currentTarget)} disabled={disabled}
          aria-label={`${t('ui.restaurantReviews.edit')}: ${title}`}>{t('ui.restaurantReviews.edit')}</Button> : null}
        {onDelete ? <Button type="button" variant="ghost" onClick={onDelete} disabled={disabled}
          aria-label={`${t('ui.restaurantReviews.delete')}: ${title}`}>{t('ui.restaurantReviews.delete')}</Button> : null}
      </div> : null}
    </div>
  </article>
}
