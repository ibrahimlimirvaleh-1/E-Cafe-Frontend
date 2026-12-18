import { useTranslation } from 'react-i18next'
import { ReviewStars } from './ReviewStars'

export function ReviewSummary({ average, count }: { average: number | null; count: number | null }) {
  const { t } = useTranslation()
  const known = count !== null && count > 0 && average !== null
  return <div className="reviews-summary">
    <h3>{t('ui.restaurantReviews.overall')}</h3>
    {known ? <div className="reviews-summary-score"><ReviewStars rating={average} /><span>{t('ui.restaurantReviews.ratings', { count })}</span></div> : <p className="reviews-muted">{t(count === 0 ? 'ui.restaurantReviews.noRatings' : 'ui.restaurantReviews.ratingUnavailable')}</p>}
  </div>
}
