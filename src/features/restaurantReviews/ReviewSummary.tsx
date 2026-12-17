import { useTranslation } from 'react-i18next'

export function ReviewSummary({ average, count }: { average: number | null; count: number | null }) {
  const { t, i18n } = useTranslation()
  const known = count !== null && count > 0 && average !== null
  return <div className="reviews-summary">
    <h3>{t('ui.restaurantReviews.overall')}</h3>
    {known ? <><p className="reviews-summary-score">{new Intl.NumberFormat(i18n.resolvedLanguage || 'az', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(average)}<span>/ 5</span></p><p className="reviews-muted">{t('ui.restaurantReviews.ratings', { count })}</p></> : <p className="reviews-muted">{t(count === 0 ? 'ui.restaurantReviews.noRatings' : 'ui.restaurantReviews.ratingUnavailable')}</p>}
  </div>
}
