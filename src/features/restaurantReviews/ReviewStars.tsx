import { Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export function ReviewStars({ rating }: { rating: number }) {
  const { t } = useTranslation()
  return <span className="review-stars" role="img" aria-label={t('ui.restaurantReviews.stars', { count: rating })}>
    {[1, 2, 3, 4, 5].map(star => <Star key={star} size={15} aria-hidden="true" fill={star <= rating ? 'currentColor' : 'none'} />)}
  </span>
}
