import { Star } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

export function ReviewRatingInput({ value, onChange, disabled = false, errorId }: { value: number; onChange: (value: number) => void; disabled?: boolean; errorId?: string }) {
  const { t } = useTranslation(), name = useId()
  return <fieldset className="review-rating-field" disabled={disabled} aria-describedby={errorId} aria-invalid={Boolean(errorId)}>
    <legend>{t('ui.restaurantReviews.yourRating')}</legend>
    <div className="review-rating-options">{[1, 2, 3, 4, 5].map(rating => <label key={rating} data-filled={rating <= value}>
      <input type="radio" name={name} value={rating} checked={rating === value} onChange={() => onChange(rating)} aria-label={t('ui.restaurantReviews.stars', { count: rating })} />
      <Star size={28} aria-hidden="true" />
    </label>)}</div>
  </fieldset>
}
