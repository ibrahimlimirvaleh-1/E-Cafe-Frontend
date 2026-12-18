import { useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { ReviewStar } from './ReviewStar'
import { formatReviewRating, parseReviewRatingInput } from './reviewRating'

export function ReviewRatingInput({ value, onChange, disabled = false, errorId }: { value: string; onChange: (value: string) => void; disabled?: boolean; errorId?: string }) {
  const { t, i18n } = useTranslation(), id = useId(), rating = parseReviewRatingInput(value)
  const dragging = useRef<number | null>(null)
  const select = (next: number) => { if (!disabled) onChange(formatReviewRating(next, i18n.resolvedLanguage)) }
  function fromPointer(element: HTMLElement, clientX: number) {
    const bounds = element.getBoundingClientRect()
    return Math.max(1, Math.min(5, Math.round((clientX - bounds.left) / bounds.width * 50) / 10))
  }
  return <fieldset className="review-rating-field" disabled={disabled}>
    <legend className="sr-only">{t('ui.restaurantReviews.yourRating')}</legend>
    <div className="review-rating-picker">
      <span className="review-rating-icons" aria-hidden="true">{[0, 1, 2, 3, 4].map(index => <ReviewStar key={index} fraction={rating === null ? 0 : rating - index} />)}</span>
      <input type="range" min={1} max={5} step={0.1} value={rating ?? 1} disabled={disabled} aria-label={t('ui.restaurantReviews.yourRating')} aria-valuenow={rating ?? 1} aria-valuetext={rating === null ? t('ui.restaurantReviews.pickHint') : t('ui.restaurantReviews.ratingValue', { value: formatReviewRating(rating, i18n.resolvedLanguage) })} aria-invalid={Boolean(errorId)} aria-describedby={`${id}-hint${errorId ? ' ' + errorId : ''}`}
        onChange={event => select(Number(event.target.value))}
        onPointerDown={event => { if (disabled || !event.isPrimary || event.button !== 0) return; event.preventDefault(); dragging.current = event.pointerId; event.currentTarget.setPointerCapture(event.pointerId); event.currentTarget.focus(); select(fromPointer(event.currentTarget, event.clientX)) }}
        onPointerMove={event => { if (dragging.current === event.pointerId) select(fromPointer(event.currentTarget, event.clientX)) }}
        onPointerUp={event => { if (dragging.current !== event.pointerId) return; dragging.current = null; select(fromPointer(event.currentTarget, event.clientX)) }}
        onPointerCancel={() => { dragging.current = null }} onLostPointerCapture={() => { dragging.current = null }}
        onKeyDown={event => {
          const direction = ['ArrowUp', 'ArrowRight'].includes(event.key) ? 1 : ['ArrowDown', 'ArrowLeft'].includes(event.key) ? -1 : 0
          if (!direction && event.key !== 'Home' && event.key !== 'End') return
          event.preventDefault()
          select(event.key === 'Home' ? 1 : event.key === 'End' ? 5 : rating === null ? 1 : Math.max(1, Math.min(5, (Math.round(rating * 10) + direction) / 10)))
        }} />
    </div>
    <output className="review-rating-value" aria-live="polite" aria-atomic="true">{rating === null ? t('ui.restaurantReviews.pickHint') : <>{formatReviewRating(rating, i18n.resolvedLanguage)}<span>/5</span></>}</output>
    <p className="sr-only" id={`${id}-hint`}>{t('ui.restaurantReviews.ratingHint')}</p>
  </fieldset>
}
