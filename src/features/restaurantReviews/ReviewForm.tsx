import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { Button } from '../../shared/ui/Button'
import { ReviewRatingInput } from './ReviewRatingInput'
import { parseReviewRatingInput } from './reviewRating'

export function ReviewForm({ rating, text, setRating, setText, onSave, onCancel, busy, disabled = false, editing, error, textMaxLength, showText = true, onAddText, visitPicker, children }: {
  rating: string; text: string; setRating: (value: string) => void; setText: (value: string) => void
  onSave: () => void; onCancel: () => void; busy: boolean; disabled?: boolean; editing: boolean; error?: string; textMaxLength?: number
  showText?: boolean; onAddText?: () => void; visitPicker?: ReactNode; children?: ReactNode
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
    if (!validRating) { form.current?.querySelector<HTMLInputElement>('input[type=range]')?.focus(); return }
    onSave()
  }}>
    {visitPicker}
    <ReviewRatingInput value={rating} onChange={setRating} disabled={disabled || busy} errorId={invalidRating ? `${id}-error` : undefined} />
    {showText ? <><label htmlFor={`${id}-text`}>{t('ui.restaurantReviews.yourReview')} <span>{t('ui.restaurantReviews.optional')}</span></label>
      <textarea id={`${id}-text`} value={text} onChange={event => setText(event.target.value)} disabled={disabled || busy} maxLength={textMaxLength} rows={4} aria-describedby={`${id}-privacy`} />
      <p id={`${id}-privacy`} className="reviews-muted">{t('ui.restaurantReviews.privacy')} {t('ui.restaurantReviews.personalData')}</p></> : <Button type="button" variant="ghost" onClick={onAddText} disabled={busy || disabled}><Plus size={16} aria-hidden="true" />{t('ui.restaurantReviews.addText')}</Button>}
    {visibleError ? <p className="reviews-error" id={`${id}-error`} role="alert">{visibleError}</p> : null}
    {children}
    <footer className="reviews-actions review-dialog-footer"><Button type="button" variant="secondary" disabled={busy} onClick={onCancel}>{t('ui.common.close')}</Button><Button type="submit" disabled={busy || disabled || !validRating}><Check size={16} aria-hidden="true" />{t(busy ? 'ui.restaurantReviews.sending' : editing ? 'ui.restaurantReviews.save' : 'ui.common.confirm')}</Button></footer>
  </form>
}
