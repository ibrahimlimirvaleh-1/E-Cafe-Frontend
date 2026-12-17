import { Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { formatReviewRating, isReviewRating } from './reviewRating'

export function ReviewStars({ rating }: { rating: number }) {
  const { t, i18n } = useTranslation(), valid = isReviewRating(rating)
  const value = valid ? formatReviewRating(rating, i18n.resolvedLanguage) : '\u2014'
  return <span className="review-stars" role="img" aria-label={valid ? t('ui.restaurantReviews.ratingValue', { value }) : t('ui.restaurantReviews.ratingUnavailable')}>
    <span className="review-stars-icons" aria-hidden="true">{[0, 1, 2, 3, 4].map(index => <span className="review-star" key={index}><Star size={15} /><span className="review-star-fill" style={{ width: `${valid ? Math.round(Math.min(1, Math.max(0, rating - index)) * 100) : 0}%` }}><Star size={15} fill="currentColor" /></span></span>)}</span>
    <span className="review-stars-value" aria-hidden="true">{value}<span>/5</span></span>
  </span>
}
