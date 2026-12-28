import { useId, useState } from 'react'
import { Minus, Plus, Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { getCurrentLanguage } from '../../shared/i18n/i18n'
import { getIntlLocale } from '../../shared/i18n/language'
import { Button } from '../../shared/ui/Button'
import type { VisitReviewFormProps } from './types/VisitReviewFormProps'
import { isVisitFeedbackRating } from './visitFeedbackContracts'
import './visit-reviews.css'

const ratings = [1, 2, 3, 4, 5]

export function VisitReviewForm({ rating, comment, setRating, setComment, onSubmit, editing, busy, locked, commentLimit, error, children }: VisitReviewFormProps) {
  const { t } = useTranslation()
  const id = useId()
  const [commentOpen, setCommentOpen] = useState(() => Boolean(comment.trim()))
  const valid = isVisitFeedbackRating(rating) && (editing || ratings.includes(rating))
  const disabled = busy || locked
  const { format: formatted } = new Intl.NumberFormat(getIntlLocale(getCurrentLanguage()))
  const CommentIcon = commentOpen ? Minus : Plus

  return <form className="review-composer visit-review-form" aria-busy={busy} onSubmit={event => {
    event.preventDefault()
    if (!disabled && valid) onSubmit()
  }}>
    <div className="visit-review-composer-body">
      <fieldset className="visit-review-rating" disabled={disabled} aria-labelledby={`${id}-rating`}>
        <legend><span className="visit-review-rating-heading">
          <span id={`${id}-rating`}>{t('ui.visitReviews.yourRating')}</span>
          <output className="visit-review-score" data-empty={rating === null} aria-live="polite"
            aria-label={rating === null ? t('ui.restaurantReviews.pickHint') : t('ui.restaurantReviews.ratingValue', { value: formatted(rating) })}>
            {rating === null ? '—' : formatted(rating)} / {formatted(5)}
          </output>
        </span></legend>
        <div className="visit-review-star-options">
          {ratings.map(value => <label key={value} data-filled={rating !== null && value <= rating}>
            <input className="sr-only" type="radio" name={id} value={value} required={!editing || !valid} checked={rating === value}
              aria-label={t('ui.restaurantReviews.ratingValue', { value: formatted(value) })} onChange={() => setRating(value)} />
            <span aria-hidden="true"><Star strokeWidth={1.6} fill={rating !== null && value <= rating ? 'currentColor' : 'none'} /></span>
          </label>)}
        </div>
      </fieldset>
      <div className="visit-review-comment">
        <button className="visit-review-comment-trigger" type="button" disabled={disabled}
          aria-expanded={commentOpen} aria-controls={`${id}-comment-panel`} onClick={() => setCommentOpen(open => !open)}>
          <span>{t(commentOpen || comment.trim() ? 'ui.restaurantReviews.yourReview' : 'ui.restaurantReviews.addText')}</span>
          <span className="visit-review-comment-optional">{t('ui.restaurantReviews.optional')}</span>
          <CommentIcon aria-hidden="true" size={16} />
        </button>
        <div className="visit-review-comment-field" id={`${id}-comment-panel`} hidden={!commentOpen}>
          <label className="sr-only" htmlFor={`${id}-comment`}>{t('ui.restaurantReviews.yourReview')}</label>
          <textarea id={`${id}-comment`} value={comment} onChange={event => setComment(event.target.value)} rows={3}
            disabled={disabled} maxLength={commentLimit} aria-describedby={`${id}-privacy`} />
        </div>
      </div>
      {error ? <p className="reviews-error" role="alert">{error}</p> : null}
      {children}
    </div>
    <footer className="reviews-actions review-dialog-footer">
      <p className="reviews-muted" id={`${id}-privacy`}>{t('ui.restaurantReviews.privacy')}</p>
      <Button type="submit" disabled={disabled || !valid}
        data-awaiting-rating={!editing && !disabled && rating === null ? '' : undefined}>
        {t(busy ? 'ui.restaurantReviews.sending' : editing ? 'ui.restaurantReviews.save' : 'ui.visitReviews.submitNew')}
      </Button>
    </footer>
  </form>
}
