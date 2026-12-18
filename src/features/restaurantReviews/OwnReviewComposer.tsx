import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { MoreHorizontal, Pencil, Plus, Star, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { ReviewDialog } from './ReviewDialog'
import { ReviewForm } from './ReviewForm'
import { ReviewOperationStatus } from './ReviewOperationStatus'
import { ReviewStars } from './ReviewStars'
import { formatReviewRating, parseReviewRatingInput } from './reviewRating'
import type { ReviewVisit } from './types/ReviewVisit'
import type { useReviewOperation } from './useReviewOperation'

export function OwnReviewComposer({ restaurantId, restaurantName, visit, canInteract, maxCommentLength, operation, refresh, mode, setMode, visitPicker }: { restaurantId: number; restaurantName?: string; visit: ReviewVisit; canInteract: boolean; maxCommentLength: number; operation: ReturnType<typeof useReviewOperation>; refresh: () => Promise<unknown>; mode: 'text' | 'rating' | null; setMode: (mode: 'text' | 'rating' | null) => void; visitPicker: ReactNode }) {
  const { t, i18n } = useTranslation(), id = useId(), region = useRef<HTMLDivElement>(null)
  const savedRating = () => visit.review ? formatReviewRating(visit.review.rating, i18n.resolvedLanguage) : ''
  const [deleting, setDeleting] = useState(false), [draft, setDraft] = useState({ rating: savedRating(), text: visit.review?.comment || '', version: visit.version, reviewId: visit.review?.id ?? null })
  const [hasDraft, setHasDraft] = useState(false), [latest, setLatest] = useState(false), [error, setError] = useState<string | undefined>()
  const submitted = useRef<string | null>(null), handled = useRef<string | null>(null)
  const entry = useRef<'text' | 'rating'>('text')
  const disabled = operation.busy || operation.locked || !canInteract
  const pending = operation.pending
  const ownPending = pending && (pending.kind === 'create' && pending.targetId === visit.visitId || pending.kind === 'edit' && pending.targetId === visit.review?.id) ? pending : null
  const canReopen = !operation.busy && (hasDraft || Boolean(ownPending))
  function begin(next: 'text' | 'rating') {
    entry.current = next
    if (ownPending) {
      setDraft({ rating: formatReviewRating(ownPending.rating!, i18n.resolvedLanguage), text: ownPending.comment || '', version: ownPending.expectedVersion!, reviewId: ownPending.kind === 'edit' ? ownPending.targetId : null })
      submitted.current = ownPending.kind
    } else if (!hasDraft) setDraft({ rating: savedRating(), text: visit.review?.comment || '', version: visit.version, reviewId: visit.review?.id ?? null })
    setHasDraft(true); setMode(draft.text || visit.review?.comment ? 'text' : next); setError(undefined)
  }
  useEffect(() => {
    const last = operation.last
    if (!last || handled.current === last.receipt.requestId || submitted.current !== last.intent.kind || last.receipt.visitId !== visit.visitId) return
    handled.current = last.receipt.requestId
    const matches = last.intent.kind === 'delete' ? !visit.review : visit.review?.id === last.receipt.reviewId && visit.review.rating === last.intent.rating && (visit.review.comment?.trim() || null) === last.intent.comment
    if (matches) { setMode(null); setHasDraft(false); setDeleting(false) } else setLatest(true)
  }, [operation.last, visit])
  async function inspectLatest() { try { await refresh(); setLatest(true) } catch { setError(t('ui.restaurantReviews.loadFailed')) } }
  function save() {
    const rating = parseReviewRatingInput(draft.rating)
    if (disabled || rating === null) return
    if (draft.text.length > maxCommentLength) { setError(t('ui.restaurantReviews.textTooLong', { count: maxCommentLength })); return }
    submitted.current = draft.reviewId ? 'edit' : 'create'
    setHasDraft(true)
    operation.start({ kind: draft.reviewId ? 'edit' : 'create', restaurantId, targetId: draft.reviewId ?? visit.visitId, expectedVersion: draft.version, rating, comment: draft.text.trim() || null })
  }
  return <div className="reviews-own" ref={region}>
    {!mode && error ? <p className="reviews-error" role="alert">{error}</p> : null}
    {visit.awaitingAdminReview ? <div className="reviews-notice"><strong>{t('ui.restaurantReviews.awaiting')}</strong><p>{t('ui.restaurantReviews.awaitingHint')}</p></div> : null}
    {mode ? <ReviewDialog title={t(draft.reviewId ? 'ui.restaurantReviews.editTitle' : 'ui.restaurantReviews.modalTitle')} context={restaurantName ? t('ui.restaurantReviews.modalContext', { restaurant: restaurantName }) : t('ui.restaurantReviews.overall')} busy={operation.busy} compact={mode === 'rating'} onClose={() => setMode(null)} returnFocus={() => region.current?.querySelector<HTMLElement>(`summary,[data-review-entry="${entry.current}"]`)?.focus()}>
      <ReviewForm rating={draft.rating} text={draft.text} setRating={rating => { setHasDraft(true); setDraft(old => ({ ...old, rating })) }} setText={text => { setHasDraft(true); setDraft(old => ({ ...old, text })) }} busy={operation.busy} disabled={disabled} editing={Boolean(draft.reviewId)} onSave={save} onCancel={() => setMode(null)} error={error} textMaxLength={maxCommentLength} showText={mode === 'text' || Boolean(draft.text)} onAddText={() => setMode('text')} visitPicker={visitPicker}>
        {visit.awaitingAdminReview ? <p className="reviews-notice">{t('ui.restaurantReviews.awaiting')}</p> : null}
        <ReviewOperationStatus operation={operation} />
        {operation.phase === 'conflict' || latest ? <div className="reviews-draft-comparison"><p>{t('ui.restaurantReviews.draftKept')}</p><Button type="button" variant="secondary" disabled={operation.busy} onClick={() => void inspectLatest()}>{t('ui.restaurantReviews.viewLatest')}</Button>
          {latest ? <><h4>{t('ui.restaurantReviews.latestSaved')}</h4>{visit.review ? <><ReviewStars rating={visit.review.rating} /><p>{visit.review.comment || t('ui.restaurantReviews.starsOnly')}</p></> : <p>{t('ui.restaurantReviews.noCurrentReview')}</p>}
            <Button type="button" disabled={operation.busy} onClick={() => { setDraft(old => ({ ...old, version: visit.version, reviewId: visit.review?.id ?? null })); operation.acceptLatest(); setLatest(false) }}>{t('ui.restaurantReviews.useLatestVersion')}</Button></> : null}
        </div> : null}
      </ReviewForm>
    </ReviewDialog> : visit.review ? <div className="reviews-own-saved"><header><strong>{t('ui.restaurantReviews.yourReview')}</strong><details className="reviews-own-menu"><summary aria-label={`${t('ui.restaurantReviews.edit')} / ${t('ui.restaurantReviews.delete')}`}><MoreHorizontal size={20} aria-hidden="true" /></summary><div><Button type="button" variant="ghost" disabled={disabled && !canReopen} onClick={() => begin('text')}><Pencil size={15} aria-hidden="true" />{t('ui.restaurantReviews.edit')}</Button><Button type="button" variant="ghost" disabled={disabled} onClick={() => setDeleting(true)}><Trash2 size={15} aria-hidden="true" />{t('ui.restaurantReviews.delete')}</Button></div></details></header><ReviewStars rating={visit.review.rating} /><p>{visit.review.comment || t('ui.restaurantReviews.starsOnly')}</p>
    </div> : visit.canCreate && canInteract || canReopen ? <div className="reviews-actions"><Button type="button" data-review-entry="text" disabled={disabled && !canReopen} onClick={() => begin('text')}><Plus size={16} aria-hidden="true" />{t('ui.restaurantReviews.write')}</Button><Button type="button" variant="secondary" data-review-entry="rating" disabled={disabled && !canReopen} onClick={() => begin('rating')}><Star size={16} aria-hidden="true" />{t('ui.restaurantReviews.rate')}</Button></div> : <p className="reviews-muted">{t('ui.restaurantReviews.eligibility.' + visit.eligibilityCode)}</p>}
    {deleting && visit.review ? <section className="reviews-confirm" aria-labelledby={`${id}-delete`}><h4 id={`${id}-delete`}>{t('ui.restaurantReviews.deleteConfirm')}</h4><p>{t('ui.restaurantReviews.deleteHint')}</p><div className="reviews-actions"><Button type="button" variant="danger" disabled={disabled} onClick={() => { submitted.current = 'delete'; operation.start({ kind: 'delete', restaurantId, targetId: visit.review!.id, expectedVersion: visit.version }) }}>{t('ui.restaurantReviews.deleteYes')}</Button><Button type="button" variant="ghost" disabled={operation.busy} onClick={() => setDeleting(false)}>{t('ui.restaurantReviews.cancel')}</Button></div></section> : null}
    {!mode && operation.phase === 'conflict' ? <Button type="button" variant="secondary" onClick={() => void refresh().then(() => { operation.acceptLatest(); setDeleting(false) }).catch(() => setError(t('ui.restaurantReviews.loadFailed')))}>{t('ui.restaurantReviews.viewLatest')}</Button> : null}
  </div>
}
