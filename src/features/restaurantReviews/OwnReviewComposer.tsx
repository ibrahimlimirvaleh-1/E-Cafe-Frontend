import { useEffect, useId, useRef, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { ReviewForm } from './ReviewForm'
import { ReviewStars } from './ReviewStars'
import { formatReviewRating, parseReviewRatingInput } from './reviewRating'
import type { ReviewVisit } from './types/ReviewVisit'
import type { useReviewOperation } from './useReviewOperation'

export function OwnReviewComposer({ restaurantId, visit, canInteract, maxCommentLength, operation, refresh }: { restaurantId: number; visit: ReviewVisit; canInteract: boolean; maxCommentLength: number; operation: ReturnType<typeof useReviewOperation>; refresh: () => Promise<unknown> }) {
  const { t, i18n } = useTranslation(), id = useId(), region = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null)
  const savedRating = () => visit.review ? formatReviewRating(visit.review.rating, i18n.resolvedLanguage) : ''
  const [open, setOpen] = useState(false), [deleting, setDeleting] = useState(false), [draft, setDraft] = useState({ rating: savedRating(), text: visit.review?.comment || '', version: visit.version, reviewId: visit.review?.id ?? null })
  const [latest, setLatest] = useState(false), [error, setError] = useState<string | undefined>()
  const submitted = useRef<string | null>(null), handled = useRef<string | null>(null)
  const disabled = operation.busy || operation.locked || !canInteract
  function begin() { setDraft({ rating: savedRating(), text: visit.review?.comment || '', version: visit.version, reviewId: visit.review?.id ?? null }); setOpen(true); setLatest(false); setError(undefined) }
  useEffect(() => { if (open) region.current?.querySelector<HTMLInputElement>('[role=spinbutton]')?.focus() }, [open])
  useEffect(() => {
    const last = operation.last
    if (!last || handled.current === last.receipt.requestId || submitted.current !== last.intent.kind || last.receipt.visitId !== visit.visitId) return
    handled.current = last.receipt.requestId
    const matches = last.intent.kind === 'delete' ? !visit.review : visit.review?.id === last.receipt.reviewId && visit.review.rating === last.intent.rating && (visit.review.comment?.trim() || null) === last.intent.comment
    if (matches) { setOpen(false); setDeleting(false); trigger.current?.focus() } else setLatest(true)
  }, [operation.last, visit])
  async function inspectLatest() { try { await refresh(); setLatest(true) } catch { setError(t('ui.restaurantReviews.loadFailed')) } }
  function save() {
    const rating = parseReviewRatingInput(draft.rating)
    if (disabled || rating === null) return
    if (draft.text.length > maxCommentLength) { setError(t('ui.restaurantReviews.textTooLong', { count: maxCommentLength })); return }
    submitted.current = draft.reviewId ? 'edit' : 'create'
    operation.start({ kind: draft.reviewId ? 'edit' : 'create', restaurantId, targetId: draft.reviewId ?? visit.visitId, expectedVersion: draft.version, rating, comment: draft.text.trim() || null })
  }
  return <div className="reviews-own" ref={region}>
    {!open && error ? <p className="reviews-error" role="alert">{error}</p> : null}
    {visit.awaitingAdminReview ? <div className="reviews-notice"><strong>{t('ui.restaurantReviews.awaiting')}</strong><p>{t('ui.restaurantReviews.awaitingHint')}</p></div> : null}
    {open ? <>
      <ReviewForm rating={draft.rating} text={draft.text} setRating={rating => setDraft(old => ({ ...old, rating }))} setText={text => setDraft(old => ({ ...old, text }))} busy={operation.busy} disabled={disabled} editing={Boolean(draft.reviewId)} onSave={save} onCancel={() => { setOpen(false); trigger.current?.focus() }} error={error} textMaxLength={maxCommentLength} />
      {operation.phase === 'conflict' || latest ? <div className="reviews-draft-comparison"><p>{t('ui.restaurantReviews.draftKept')}</p><Button type="button" variant="secondary" disabled={operation.busy} onClick={() => void inspectLatest()}>{t('ui.restaurantReviews.viewLatest')}</Button>
        {latest ? <><h4>{t('ui.restaurantReviews.latestSaved')}</h4>{visit.review ? <><ReviewStars rating={visit.review.rating} /><p>{visit.review.comment || t('ui.restaurantReviews.starsOnly')}</p></> : <p>{t('ui.restaurantReviews.noCurrentReview')}</p>}
          <Button type="button" disabled={operation.busy} onClick={() => { setDraft(old => ({ ...old, version: visit.version, reviewId: visit.review?.id ?? null })); operation.acceptLatest(); setLatest(false) }}>{t('ui.restaurantReviews.useLatestVersion')}</Button></> : null}
      </div> : null}
    </> : <>{visit.review ? <div className="reviews-own-saved"><strong>{t('ui.restaurantReviews.yourReview')}</strong><ReviewStars rating={visit.review.rating} /><p>{visit.review.comment || t('ui.restaurantReviews.starsOnly')}</p>
      <div className="reviews-actions"><button ref={trigger} className="ui-button ui-button-secondary" type="button" disabled={disabled} onClick={begin}><Pencil size={15} aria-hidden="true" />{t('ui.restaurantReviews.edit')}</button><Button type="button" variant="ghost" disabled={disabled} onClick={() => setDeleting(true)}><Trash2 size={15} aria-hidden="true" />{t('ui.restaurantReviews.delete')}</Button></div>
    </div> : visit.canCreate && canInteract ? <button ref={trigger} className="ui-button ui-button-primary" type="button" disabled={disabled} onClick={begin}><Plus size={16} aria-hidden="true" />{t('ui.restaurantReviews.write')}</button> : <p className="reviews-muted">{t('ui.restaurantReviews.eligibility.' + visit.eligibilityCode)}</p>}</>}
    {deleting && visit.review ? <section className="reviews-confirm" aria-labelledby={`${id}-delete`}><h4 id={`${id}-delete`}>{t('ui.restaurantReviews.deleteConfirm')}</h4><p>{t('ui.restaurantReviews.deleteHint')}</p><div className="reviews-actions"><Button type="button" variant="danger" disabled={disabled} onClick={() => { submitted.current = 'delete'; operation.start({ kind: 'delete', restaurantId, targetId: visit.review!.id, expectedVersion: visit.version }) }}>{t('ui.restaurantReviews.deleteYes')}</Button><Button type="button" variant="ghost" disabled={operation.busy} onClick={() => setDeleting(false)}>{t('ui.restaurantReviews.cancel')}</Button></div></section> : null}
    {!open && operation.phase === 'conflict' ? <Button type="button" variant="secondary" onClick={() => void refresh().then(() => { operation.acceptLatest(); setDeleting(false) }).catch(() => setError(t('ui.restaurantReviews.loadFailed')))}>{t('ui.restaurantReviews.viewLatest')}</Button> : null}
  </div>
}
