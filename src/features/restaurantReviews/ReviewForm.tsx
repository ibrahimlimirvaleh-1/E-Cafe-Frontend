import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Send } from 'lucide-react'
import { Button } from '../../shared/ui/Button'
import { ReviewRatingInput } from './ReviewRatingInput'
import { parseReviewRatingInput } from './reviewRating'

export function ReviewForm({ rating, text, setRating, setText, onSave, onCancel, busy, disabled = false, editing, error, textMaxLength }: {
  rating: string; text: string; setRating: (value: string) => void; setText: (value: string) => void
  onSave: () => void; onCancel: () => void; busy: boolean; disabled?: boolean; editing: boolean; error?: string; textMaxLength?: number
}) {
  const { t } = useTranslation(), id = useId(), form = useRef<HTMLFormElement>(null)
  const [submitted, setSubmitted] = useState(false)
  const validRating = parseReviewRatingInput(rating) !== null
  const invalidRating = (submitted || Boolean(error)) && !validRating
  const visibleError = invalidRating ? t('ui.restaurantReviews.ratingRequired') : error
  return <form ref={form} className="review-composer" aria-busy={busy} onSubmit={event => {
    event.preventDefault()
    if (disabled || busy) return
    setSubmitted(true)
    if (!validRating) { form.current?.querySelector<HTMLInputElement>('[role=spinbutton]')?.focus(); return }
    onSave()
  }}>
    <h3>{t('ui.restaurantReviews.experience')}</h3>
    <ReviewRatingInput value={rating} onChange={setRating} disabled={disabled || busy} errorId={invalidRating ? `${id}-error` : undefined} />
    <label htmlFor={`${id}-text`}>{t('ui.restaurantReviews.yourReview')} <span>{t('ui.restaurantReviews.optional')}</span></label>
    <textarea id={`${id}-text`} value={text} onChange={event => setText(event.target.value)} disabled={disabled || busy} maxLength={textMaxLength} rows={4} aria-describedby={`${id}-privacy`} />
    <p id={`${id}-privacy`} className="reviews-muted">{t('ui.restaurantReviews.privacy')} {t('ui.restaurantReviews.personalData')}</p>
    {visibleError ? <p className="reviews-error" id={`${id}-error`} role="alert">{visibleError}</p> : null}
    <div className="reviews-actions"><Button type="submit" disabled={busy || disabled}><Send size={15} aria-hidden="true" />{t(busy ? 'ui.restaurantReviews.sending' : editing ? 'ui.restaurantReviews.save' : 'ui.restaurantReviews.post')}</Button><Button type="button" variant="ghost" disabled={busy || disabled} onClick={onCancel}>{t('ui.restaurantReviews.cancel')}</Button></div>
  </form>
}
