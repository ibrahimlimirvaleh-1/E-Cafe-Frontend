import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { ReviewStar } from '../restaurantReviews/ReviewStar'
import type { VisitReviewFormProps } from './types/VisitReviewFormProps'
import { isVisitFeedbackRating } from './visitFeedbackContracts'
import './visit-reviews.css'

const ratings = [1, 2, 3, 4, 5]

export function VisitReviewForm({ rating, comment, setRating, setComment, onSubmit, onClose, editing, busy, locked, commentLimit, error, children }: VisitReviewFormProps) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const valid = isVisitFeedbackRating(rating) && (editing || ratings.includes(rating))
  const disabled = busy || locked
  const formatted = (value: number) => new Intl.NumberFormat(i18n.resolvedLanguage).format(value)

  return <form className="review-composer visit-review-form" aria-busy={busy} onSubmit={event => {
    event.preventDefault()
    if (!disabled && valid) onSubmit()
  }}>
    <fieldset className="visit-review-rating" disabled={disabled}>
      <legend>{t('ui.visitReviews.yourRating')}</legend>
      <div className="visit-review-star-options">
        {ratings.map(value => <label key={value}>
          <input className="sr-only" type="radio" name={id} value={value} required={!editing || !valid} checked={rating === value}
            aria-label={t('ui.restaurantReviews.ratingValue', { value: formatted(value) })} onChange={() => setRating(value)} />
          <span aria-hidden="true"><ReviewStar fraction={rating !== null && value <= rating ? 1 : 0} /></span>
        </label>)}
      </div>
      <output className="reviews-muted" aria-live="polite">
        {rating === null ? t('ui.restaurantReviews.pickHint') : t('ui.restaurantReviews.ratingValue', { value: formatted(rating) })}
      </output>
    </fieldset>
    <label htmlFor={`${id}-comment`}>{t('ui.restaurantReviews.yourReview')} <span>{t('ui.restaurantReviews.optional')}</span></label>
    <textarea id={`${id}-comment`} value={comment} onChange={event => setComment(event.target.value)} rows={4}
      disabled={disabled} maxLength={commentLimit} aria-describedby={`${id}-privacy`} />
    <p className="reviews-muted" id={`${id}-privacy`}>{t('ui.restaurantReviews.privacy')}</p>
    {error ? <p className="reviews-error" role="alert">{error}</p> : null}
    {children}
    <footer className="reviews-actions review-dialog-footer">
      <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>{t('ui.common.close')}</Button>
      <Button type="submit" disabled={disabled || !valid}>
        {t(busy ? 'ui.restaurantReviews.sending' : editing ? 'ui.restaurantReviews.save' : 'ui.visitReviews.publish')}
      </Button>
    </footer>
  </form>
}
