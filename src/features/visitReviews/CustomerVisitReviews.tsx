import { useEffect, useId, useRef, useState } from 'react'
import { ConciergeBell, Utensils } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../shared/auth/AuthContext'
import { Button } from '../../shared/ui/Button'
import { ReviewDialog } from '../restaurantReviews/ReviewDialog'
import { ReviewsReadState } from '../restaurantReviews/ReviewsReadState'
import { useReviewPages } from '../restaurantReviews/useReviewPages'
import { useReviewScope } from '../restaurantReviews/useReviewScope'
import type { ReviewScope } from '../restaurantReviews/types/ReviewScope'
import { VisitReviewForm } from './VisitReviewForm'
import { VisitReviewTargetCard } from './VisitReviewTargetCard'
import { VisitFeedbackOperationStatus } from './VisitFeedbackOperationStatus'
import { useVisitFeedbackOperation } from './useVisitFeedbackOperation'
import { visitFeedbackApi } from './visitFeedbackApi'
import type { VisitFeedbackOption } from './types/VisitFeedbackOption'
import type { VisitReviewEditor } from './types/VisitReviewEditor'

export function CustomerVisitReviews({ restaurantId, visitId, restaurantName }: { restaurantId: number; visitId: number; restaurantName: string }) {
  const scope = useReviewScope(restaurantId, 'customer'), { scopeRevision } = useAuth()
  return scope ? <CustomerVisitPanel key={`${scope.key}:${scopeRevision}:${visitId}`} scope={scope} visitId={visitId} restaurantName={restaurantName} /> : null
}

function CustomerVisitPanel({ scope, visitId, restaurantName }: { scope: ReviewScope; visitId: number; restaurantName: string }) {
  const { t } = useTranslation(), id = useId(), rid = scope.restaurantId
  const heading = useRef<HTMLHeadingElement>(null), reloadRequest = useRef<AbortController | null>(null)
  const [editor, setEditor] = useState<VisitReviewEditor | null>(null)
  const feed = useReviewPages(async (signal, beforeId?: number) => {
    const page = await visitFeedbackApi.context(rid, visitId, signal, beforeId)
    if (!scope.current()) throw new DOMException('Review session changed', 'AbortError')
    return { ...page.foods, service: page.service, eligibilityCode: page.eligibilityCode }
  }, (item: VisitFeedbackOption) => item.itemId!)
  const operation = useVisitFeedbackOperation(scope, `visit:${visitId}`,
    intent => intent.kind === 'create' ? intent.visitId === visitId : intent.kind === 'edit' || intent.kind === 'delete',
    (signal, intent) => intent.kind === 'delete' ? feed.reload(signal) : feed.refreshLoaded(signal))

  useEffect(() => { if (operation.last) setEditor(null) }, [operation.last])
  useEffect(() => () => reloadRequest.current?.abort(), [])

  const cardId = (itemId: number | null) => `${id}-review-${itemId ?? 'service'}`
  const edit = (option: VisitFeedbackOption, title: string, mode: VisitReviewEditor['mode'], trigger?: HTMLButtonElement) => setEditor({
    mode, option, title, rating: option.review?.rating ?? null, comment: option.review?.comment ?? '',
    trigger: trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null),
  })
  function restoreComposerFocus(current: VisitReviewEditor) {
    if (current.mode === 'delete') {
      const destination = current.trigger?.isConnected ? current.trigger : heading.current
      destination?.focus()
      return
    }
    if (!scope.current()) return
    if (current.trigger?.isConnected) {
      current.trigger.focus({ preventScroll: true })
      if (document.activeElement === current.trigger) return
    }
    const replacement = document.getElementById(cardId(current.option.itemId))?.querySelector<HTMLButtonElement>('button:not(:disabled)')
    const destination = replacement ?? heading.current
    destination?.focus()
  }
  async function reloadLatest() {
    const latest = await (editor?.mode === 'delete' ? feed.reload() : feed.refreshLoaded())
    if (!editor) { operation.acceptLatest(); return }
    const previous = editor.option
    let updated = previous.itemId === null ? latest.service : latest.items.find(row => row.itemId === previous.itemId)
    if (!updated && previous.itemId !== null) {
      const before = previous.itemId < 2147483647 ? previous.itemId + 1 : undefined
      reloadRequest.current?.abort()
      const controller = new AbortController(); reloadRequest.current = controller
      try {
        const page = await visitFeedbackApi.context(rid, visitId, controller.signal, before)
        controller.signal.throwIfAborted()
        updated = page.foods.items.find(row => row.itemId === previous.itemId)
      } finally { if (reloadRequest.current === controller) reloadRequest.current = null }
    }
    if (!scope.current() || !updated || updated.review?.id !== previous.review?.id || (!updated.review && !updated.canCreate)) return
    setEditor(current => current === editor ? { ...current, option: updated } : current)
    operation.acceptLatest()
  }

  const renderOption = (option: VisitFeedbackOption) => {
    const food = option.itemId !== null, title = food ? option.itemName! : t('ui.visitReviews.serviceTarget')
    return <VisitReviewTargetCard key={option.itemId ?? 'service'} id={cardId(option.itemId)} title={title} kind={food ? 'food' : 'service'}
      review={option.review} awaitingAdminReview={option.awaitingAdminReview} disabled={operation.locked || feed.loading}
      onAdd={option.canCreate && !option.review ? trigger => edit(option, title, 'review', trigger) : undefined}
      onEdit={option.review ? trigger => edit(option, title, 'review', trigger) : undefined}
      onDelete={option.review ? () => edit(option, title, 'delete') : undefined} />
  }
  const status = <VisitFeedbackOperationStatus operation={operation} onReload={reloadLatest} />
  const deleting = editor?.mode === 'delete'
  const service = editor?.option.itemId === null
  return <section className="restaurant-reviews visit-review-panel" aria-labelledby={id}>
    <h3 id={id} ref={heading} tabIndex={-1}>{t('ui.visitReviews.visit')}</h3>
    {!editor ? status : null}
    {feed.loading && !feed.data ? <ReviewsReadState state="loading" /> : null}
    {feed.error ? <ReviewsReadState state="error" retry={() => void feed.reload().catch(() => {})} /> : null}
    {feed.data && !feed.error ? <>
      {feed.data.eligibilityCode === 'Eligible' || feed.data.service.review ? renderOption(feed.data.service)
        : <p className="reviews-muted">{t('ui.visitReviews.notEligible')}</p>}
      {feed.data.items.length ? <><h4>{t('ui.visitReviews.servedFood')}</h4><div className="visit-review-targets">
        {feed.data.items.map(renderOption)}
      </div></> : null}
      {feed.data.nextBeforeId ? <Button type="button" variant="secondary" disabled={feed.loading || operation.busy} onClick={() => void feed.more().catch(() => {})}>{t('ui.restaurantReviews.more')}</Button> : null}
    </> : null}
    {editor ? <ReviewDialog title={deleting ? t('ui.restaurantReviews.deleteConfirm') : editor.title}
      context={deleting ? `${restaurantName} · ${editor.title}` : restaurantName}
      visitComposer={deleting ? undefined : { label: t(service ? 'ui.visitReviews.serviceKind' : 'ui.visitReviews.foodKind'),
        icon: service ? <ConciergeBell size={20} /> : <Utensils size={20} /> }}
      busy={operation.busy} onClose={() => setEditor(null)} returnFocus={() => restoreComposerFocus(editor)}>
      {editor.mode === 'delete' ? <div className="review-composer">
        <p className="reviews-muted">{t('ui.restaurantReviews.deleteHint')}</p>
        {status}
        <footer className="reviews-actions review-dialog-footer">
          <Button type="button" variant="secondary" disabled={operation.busy} onClick={() => setEditor(null)}>{t('ui.common.close')}</Button>
          <Button type="button" variant="danger" disabled={operation.locked || feed.loading} onClick={() => {
            if (editor.option.review) operation.start(rid, { kind: 'delete', reviewId: editor.option.review.id, expectedVersion: editor.option.version })
          }}>{t('ui.restaurantReviews.delete')}</Button>
        </footer>
      </div> : <VisitReviewForm rating={editor.rating} comment={editor.comment}
        setRating={rating => setEditor(value => value && { ...value, rating })}
        setComment={comment => setEditor(value => value && { ...value, comment })}
        editing={Boolean(editor.option.review)} busy={operation.busy} locked={operation.locked || feed.loading}
        commentLimit={1000} onSubmit={() => {
          if (editor.rating === null) return
          const common = { expectedVersion: editor.option.version, rating: editor.rating, comment: editor.comment.trim() || null }
          if (editor.option.review) operation.start(rid, { kind: 'edit', reviewId: editor.option.review.id, ...common })
          else if (editor.option.canCreate) operation.start(rid, { kind: 'create', visitId, itemId: editor.option.itemId, ...common })
        }}>{operation.last ? null : status}</VisitReviewForm>}
    </ReviewDialog> : null}
  </section>
}
