import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import { reviewApi } from './reviewApi'
import { useReviewRead } from './useReviewRead'
import { useReviewPages } from './useReviewPages'
import { useReviewOperation } from './useReviewOperation'
import { ReviewOperationStatus } from './ReviewOperationStatus'
import { ReviewsReadState } from './ReviewsReadState'
import { ReviewCard } from './ReviewCard'
import type { ReviewScope } from './types/ReviewScope'
import type { ModerationReview } from './types/ModerationReview'
import type { ReviewReport } from './types/ReviewReport'
import type { ReviewPage } from './types/ReviewPage'
import type { ReviewHistoryPage } from './types/ReviewHistoryPage'
import type { ReviewModerationHistory } from './types/ReviewModerationHistory'

export function ModerationReviewEditor({ scope, visitId, refreshList, onLocked }: { scope: ReviewScope; visitId: number; refreshList: (signal: AbortSignal) => Promise<unknown>; onLocked: (locked: boolean) => void }) {
  const { t } = useTranslation(), id = useId(), cache = useRef<ModerationReview | null>(null)
  const current = useReviewRead(async signal => (await reviewApi.moderation(signal, scope.restaurantId, visitId === 2147483647 ? undefined : visitId + 1)).items.find(row => row.visitId === visitId) ?? null)
  const reports = useReviewPages<ReviewReport, number, ReviewPage<ReviewReport>>((signal, cursor) => reviewApi.reports(visitId, signal, cursor), row => row.id)
  const history = useReviewPages<ReviewModerationHistory, string, ReviewHistoryPage>((signal, cursor) => reviewApi.history(visitId, signal, cursor), row => row.id)
  if (current.data) cache.current = current.data
  const row = current.data ?? cache.current
  const [draft, setDraft] = useState<{ restricted: boolean; version: number; reason: string } | null>(null), [latest, setLatest] = useState(false)
  const operation = useReviewOperation(scope, async signal => { await Promise.all([current.reload(signal), refreshList(signal), reports.reload(signal), history.reload(signal)]) })
  const handled = useRef<string | null>(null)
  useEffect(() => { onLocked(operation.busy || operation.locked); return () => onLocked(false) }, [operation.busy, operation.locked])
  useEffect(() => { if (operation.last && operation.last.receipt.requestId !== handled.current) { handled.current = operation.last.receipt.requestId; setDraft(null); setLatest(false) } }, [operation.last])
  const disabled = current.loading || current.error || !current.data || operation.busy || operation.locked
  const date = formatReservationDateTime
  return <section className="reviews-editor" aria-busy={current.loading}>
    <h2>{t('ui.restaurantReviews.moderate')}</h2>
    {current.error ? <ReviewsReadState state="error" retry={() => void current.reload().catch(() => {})} /> : current.loading && !row ? <ReviewsReadState state="loading" /> : null}
    {row ? <><p className="reviews-notice">{t(row.isRestricted ? 'ui.restaurantReviews.hidden' : 'ui.restaurantReviews.visible')}{row.isDeleted ? ` · ${t('ui.restaurantReviews.authorDeleted')}` : ''}</p>
      {row.review ? <ReviewCard authorName={row.review.authorName} rating={row.review.rating} text={row.review.comment} createdAt={row.review.createdAt} edited={Boolean(row.review.editedAt)} likeCount={row.review.likeCount} liked={false} reply={row.review.reply ? { text: row.review.reply.body, edited: row.review.reply.isEdited } : null} /> : <p>{t('ui.restaurantReviews.noCurrentReview')}</p>}
      <p className="reviews-muted">{t('ui.restaurantReviews.moderationHint')}</p>
      <Button type="button" variant="secondary" disabled={disabled} onClick={() => { setDraft({ restricted: !row.isRestricted, version: row.version, reason: '' }); setLatest(false) }}>{t(row.isRestricted ? 'ui.restaurantReviews.restore' : 'ui.restaurantReviews.hide')}</Button>
      {draft ? <form className="reviews-staff-form" onSubmit={event => { event.preventDefault(); if (!disabled && draft.reason.trim()) operation.start({ kind: 'moderate', restaurantId: scope.restaurantId, targetId: visitId, expectedVersion: draft.version, restricted: draft.restricted, reason: draft.reason }) }}>
        <h3>{t(draft.restricted ? 'ui.restaurantReviews.hide' : 'ui.restaurantReviews.restore')}</h3><label htmlFor={`${id}-reason`}>{t('ui.restaurantReviews.decisionReason')}</label><textarea id={`${id}-reason`} required value={draft.reason} disabled={operation.locked || operation.busy} onChange={event => setDraft({ ...draft, reason: event.target.value })} />
        <div className="reviews-actions"><Button type="submit" disabled={disabled || !draft.reason.trim()}>{t('ui.restaurantReviews.confirm')}</Button><Button type="button" variant="ghost" disabled={operation.locked || operation.busy} onClick={() => setDraft(null)}>{t('ui.restaurantReviews.cancel')}</Button></div>
      </form> : null}
      {operation.phase === 'conflict' ? <div className="reviews-draft-comparison"><p>{t('ui.restaurantReviews.draftKept')}</p><Button type="button" variant="secondary" onClick={() => void current.reload().then(() => setLatest(true)).catch(() => {})}>{t('ui.restaurantReviews.viewLatest')}</Button>{latest ? <><p>{t('ui.restaurantReviews.latestSaved')}: {t(current.data?.isRestricted ? 'ui.restaurantReviews.hidden' : 'ui.restaurantReviews.visible')}</p><Button type="button" disabled={current.loading || current.error || !current.data} onClick={() => { if (current.data) setDraft(old => old ? { ...old, version: current.data!.version } : old); operation.acceptLatest(); setLatest(false) }}>{t('ui.restaurantReviews.useLatestVersion')}</Button></> : null}</div> : null}
    </> : !current.loading && !current.error ? <p>{t('ui.restaurantReviews.noCurrentReview')}</p> : null}
    {operation.phase === 'conflict' && !current.loading && !current.error && !current.data ? <Button type="button" variant="secondary" onClick={() => { operation.acceptLatest(); setLatest(false) }}>{t('ui.restaurantReviews.confirm')}</Button> : null}
    <ReviewOperationStatus operation={operation} />
    <details className="reviews-audit"><summary>{t('ui.restaurantReviews.reports')}</summary>{reports.error ? <ReviewsReadState state="error" retry={() => void reports.reload().catch(() => {})} /> : null}{reports.loading ? <ReviewsReadState state="loading" /> : null}{!reports.loading && !reports.data?.items.length && !reports.error ? <p>{t('ui.restaurantReviews.noReports')}</p> : null}<ul>{reports.data?.items.map(report => <li key={report.id}><time dateTime={report.createdAt}>{date(report.createdAt)}</time><p>{report.reason}</p></li>)}</ul>{reports.data?.nextBeforeId ? <Button type="button" variant="ghost" disabled={reports.loading} onClick={() => void reports.more().catch(() => {})}>{t('ui.restaurantReviews.more')}</Button> : null}</details>
    <details className="reviews-audit"><summary>{t('ui.restaurantReviews.history')}</summary>{history.error ? <ReviewsReadState state="error" retry={() => void history.reload().catch(() => {})} /> : null}{history.loading ? <ReviewsReadState state="loading" /> : null}<ol>{history.data?.items.map(entry => <li key={entry.id}><strong>{t(entry.isRestricted ? 'ui.restaurantReviews.hidden' : 'ui.restaurantReviews.visible')}</strong><time dateTime={entry.at}>{date(entry.at)}</time><p>{entry.reason}</p></li>)}</ol>{history.data?.nextBeforeId ? <Button type="button" variant="ghost" disabled={history.loading} onClick={() => void history.more().catch(() => {})}>{t('ui.restaurantReviews.more')}</Button> : null}</details>
  </section>
}
