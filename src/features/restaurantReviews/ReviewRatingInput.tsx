import { Minus, Plus } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { ReviewStars } from './ReviewStars'
import { formatReviewRating, parseReviewRatingInput } from './reviewRating'

export function ReviewRatingInput({ value, onChange, disabled = false, errorId }: { value: string; onChange: (value: string) => void; disabled?: boolean; errorId?: string }) {
  const { t, i18n } = useTranslation(), id = useId(), rating = parseReviewRatingInput(value)
  const canDecrease = rating !== null && rating > 1, canIncrease = rating !== null ? rating < 5 : !value.trim()
  function step(direction: -1 | 1) {
    if (disabled || direction === -1 && !canDecrease || direction === 1 && !canIncrease) return
    const next = rating === null ? 1 : (Math.round(rating * 10) + direction) / 10
    onChange(formatReviewRating(next, i18n.resolvedLanguage))
  }
  return <fieldset className="review-rating-field" disabled={disabled}>
    <legend>{t('ui.restaurantReviews.yourRating')}</legend>
    <div className="review-rating-picker">
      <button type="button" disabled={disabled || !canDecrease} aria-label={t('ui.restaurantReviews.decreaseRating')} title={t('ui.restaurantReviews.decreaseRating')} onClick={() => step(-1)}><Minus size={18} aria-hidden="true" /></button>
      <input type="text" role="spinbutton" inputMode="decimal" value={value} disabled={disabled} aria-label={t('ui.restaurantReviews.yourRating')} aria-valuemin={1} aria-valuemax={5} aria-valuenow={rating ?? undefined} aria-valuetext={rating === null ? undefined : t('ui.restaurantReviews.ratingValue', { value: formatReviewRating(rating, i18n.resolvedLanguage) })} aria-invalid={Boolean(errorId)} aria-describedby={`${id}-hint${errorId ? ' ' + errorId : ''}`} onChange={event => onChange(event.target.value)} onKeyDown={event => { if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); step(event.key === 'ArrowUp' ? 1 : -1) } }} />
      <button type="button" disabled={disabled || !canIncrease} aria-label={t('ui.restaurantReviews.increaseRating')} title={t('ui.restaurantReviews.increaseRating')} onClick={() => step(1)}><Plus size={18} aria-hidden="true" /></button>
    </div>
    <p className="reviews-muted" id={`${id}-hint`}>{t('ui.restaurantReviews.ratingHint')}</p>
    <div className="review-rating-preview" aria-live="polite" aria-atomic="true" aria-hidden={rating === null}><ReviewStars rating={rating ?? 0} /></div>
  </fieldset>
}
