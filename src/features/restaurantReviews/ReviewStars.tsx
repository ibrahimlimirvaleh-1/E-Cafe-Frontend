import { useTranslation } from 'react-i18next'
import { formatReviewRating, isReviewRating } from './reviewRating'
import { ReviewStar } from './ReviewStar'

export function ReviewStars({ rating }: { rating: number }) {
  const { t, i18n } = useTranslation(), valid = isReviewRating(rating)
  const value = valid ? formatReviewRating(rating, i18n.resolvedLanguage) : '\u2014'
  return <span className="review-stars" role="img" aria-label={valid ? t('ui.restaurantReviews.ratingValue', { value }) : t('ui.restaurantReviews.ratingUnavailable')}>
    <span className="review-stars-icons" aria-hidden="true">{[0, 1, 2, 3, 4].map(index => <span className="review-star" key={index}><ReviewStar fraction={valid ? rating - index : 0} /></span>)}</span>
    <span className="review-stars-value" aria-hidden="true">{value}<span>/5</span></span>
  </span>
}
