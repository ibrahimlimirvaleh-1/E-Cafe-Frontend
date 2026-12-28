import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Flag, MessageSquare, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { useAuth } from '../../shared/auth/AuthContext'
import { Badge } from '../../shared/ui/Badge'
import { Button } from '../../shared/ui/Button'
import { formatDateInBaku } from '../../shared/lib/dateFormatting'
import { ReviewCard } from '../restaurantReviews/ReviewCard'
import { ReviewsReadState } from '../restaurantReviews/ReviewsReadState'
import { useReviewPages } from '../restaurantReviews/useReviewPages'
import { useReviewScope } from '../restaurantReviews/useReviewScope'
import type { PublicReview } from '../restaurantReviews/types/PublicReview'
import type { ReviewReport } from '../restaurantReviews/types/ReviewReport'
import type { ReviewModerationHistory } from '../restaurantReviews/types/ReviewModerationHistory'
import type { ReviewScope } from '../restaurantReviews/types/ReviewScope'
import type { VisitFeedbackAdminRow } from './types/VisitFeedbackAdminRow'
import type { VisitFeedbackManagementRow } from './types/VisitFeedbackManagementRow'
import type { VisitReviewKind } from './types/VisitReviewKind'
import type { VisitReviewStaffRead } from './types/VisitReviewStaffRead'
import { VisitFeedbackOperationStatus } from './VisitFeedbackOperationStatus'
import { VisitReviewReasonDialog } from './VisitReviewReasonDialog'
import { useVisitFeedbackOperation } from './useVisitFeedbackOperation'
import { visitFeedbackApi } from './visitFeedbackApi'
import '../restaurantReviews/restaurant-reviews.css'
import './visit-reviews.css'

const kinds: readonly VisitReviewKind[] = ['service', 'food']

export function VisitReviewWorkspace({ mode }: { mode: 'admin' | 'manager' }) {
  const { restaurantId } = useParams(), { t, i18n } = useTranslation(), { scopeRevision } = useAuth()
  const scope = useReviewScope(mode === 'admin' ? 1 : Number(restaurantId), mode)
  const heading = useRef<HTMLHeadingElement>(null)
  const [kind, setKind] = useState<VisitReviewKind>('service'), [locked, setLocked] = useState(false)
  const identity = `${scope?.key}:${scopeRevision}:${i18n.resolvedLanguage}:${kind}`
  const fallbackFocus = () => { if (scope?.current()) heading.current?.focus() }
  return <main className="admin-page restaurant-reviews visit-review-workspace">
    <h1 ref={heading} tabIndex={-1}>{t('ui.visitReviews.manage')}</h1>
    {scope ? <>
      <div className="reviews-actions" role="group" aria-label={t('ui.visitReviews.manage')}>
        {kinds.map(value => <Button key={value} type="button" variant={kind === value ? 'primary' : 'secondary'}
          aria-pressed={kind === value} disabled={locked} onClick={() => setKind(value)}>{t(`ui.visitReviews.${value}`)}</Button>)}
      </div>
      {mode === 'manager' ? <ManagerVisitReviews key={identity} scope={scope} kind={kind} setLocked={setLocked} fallbackFocus={fallbackFocus} />
        : <AdminVisitReviews key={identity} scope={scope} kind={kind} setLocked={setLocked} fallbackFocus={fallbackFocus} />}
    </> : <p role="alert">{t('ui.restaurantReviews.denied')}</p>}
  </main>
}

function StaffCard({ review, children }: { review: PublicReview; children?: ReactNode }) {
  return <ReviewCard authorName={review.authorName} rating={Number(review.rating.toFixed(1))} text={review.comment}
    createdAt={review.createdAt} edited={review.editedAt !== null} likeCount={review.likeCount} liked={false}
    reply={review.reply ? { text: review.reply.body, edited: review.reply.isEdited } : null}>{children}</ReviewCard>
}

function ManagerVisitReviews({ scope, kind, setLocked, fallbackFocus }: { scope: ReviewScope; kind: VisitReviewKind; setLocked: (value: boolean) => void; fallbackFocus: () => void }) {
  const { t } = useTranslation(), rid = scope.restaurantId
  const feed = useReviewPages((signal, cursor?: number) => visitFeedbackApi.management(rid, kind, signal, cursor), (r: VisitFeedbackManagementRow) => r.review.id)
  const operation = useVisitFeedbackOperation(scope, 'manager', i => i.kind === 'reply' || i.kind === 'report', signal => feed.reload(signal))
  const [action, setAction] = useState<{ kind: 'reply' | 'report'; review: PublicReview } | null>(null), [text, setText] = useState('')
  useEffect(() => { if (operation.last) setAction(null) }, [operation.last])
  useEffect(() => { setLocked(operation.locked); return () => setLocked(false) }, [operation.locked, setLocked])
  const start = (kind: 'reply' | 'report', review: PublicReview) => { setText(''); setAction({ kind, review }) }
  const status = <VisitFeedbackOperationStatus operation={operation} onReload={async () => {
    const fresh = await feed.reload()
    if (action && !fresh.items.some(row => row.review.id === action.review.id && (action.kind === 'report' || row.canReply))) setAction(null)
    operation.acceptLatest()
  }} />
  const isReply = action?.kind === 'reply'
  return <div className="visit-review-staff-feed">
    {!action ? status : null}
    <StaffReadState feed={feed} />
    {!feed.error ? feed.data?.items.map(row => <StaffCard key={row.review.id} review={row.review}>
      {row.itemId ? <p className="reviews-muted">{t('ui.visitReviews.itemReference', { id: row.itemId })}</p> : null}
      <div className="reviews-actions">
        {row.canReply ? <Button type="button" disabled={operation.locked || feed.loading} onClick={() => start('reply', row.review)}><MessageSquare size={16} aria-hidden="true" />{t('ui.restaurantReviews.replyTitle')}</Button> : null}
        <Button type="button" variant="secondary" disabled={operation.locked || feed.loading} onClick={() => start('report', row.review)}><Flag size={16} aria-hidden="true" />{t('ui.restaurantReviews.reportAction')}</Button>
      </div>
    </StaffCard>) : null}
    <StaffMore feed={feed} disabled={operation.locked} />
    {action ? <VisitReviewReasonDialog title={t(isReply ? 'ui.restaurantReviews.replyTitle' : 'ui.restaurantReviews.report')}
      context={action.review.authorName} label={t(isReply ? 'ui.restaurantReviews.replyTitle' : 'ui.restaurantReviews.reportReason')}
      action={t(isReply ? 'ui.restaurantReviews.save' : 'ui.restaurantReviews.reportAction')} reason={text} setReason={setText}
      busy={operation.busy} locked={operation.locked || feed.loading} limit={1000} onClose={() => setAction(null)} fallbackFocus={fallbackFocus}
      onSubmit={() => {
        if (action.kind === 'reply') operation.start(rid, { kind: 'reply', reviewId: action.review.id, body: text.trim() })
        else operation.start(rid, { kind: 'report', reviewId: action.review.id, reason: text.trim() })
      }}>
      {!isReply ? <p className="reviews-muted">{t('ui.restaurantReviews.reportNoHide')}</p> : null}
      {status}
    </VisitReviewReasonDialog> : null}
  </div>
}

function AdminVisitReviews({ scope, kind, setLocked, fallbackFocus }: { scope: ReviewScope; kind: VisitReviewKind; setLocked: (value: boolean) => void; fallbackFocus: () => void }) {
  const { t } = useTranslation()
  const feed = useReviewPages((signal, cursor?: number) => visitFeedbackApi.moderation(kind, signal, cursor), (r: VisitFeedbackAdminRow) => r.targetId)
  const operation = useVisitFeedbackOperation(scope, 'moderator', i => i.kind === 'moderate', signal => feed.reload(signal))
  const [action, setAction] = useState<VisitFeedbackAdminRow | null>(null), [reason, setReason] = useState('')
  useEffect(() => { if (operation.last) setAction(null) }, [operation.last])
  useEffect(() => { setLocked(operation.locked); return () => setLocked(false) }, [operation.locked, setLocked])
  const status = <VisitFeedbackOperationStatus operation={operation} onReload={async () => {
    const fresh = await feed.reload()
    if (!action) { operation.acceptLatest(); return }
    const current = fresh.items.find(row => row.targetId === action.targetId && row.restaurantId === action.restaurantId)
    setAction(current ?? null)
    operation.acceptLatest()
  }} />
  return <div className="visit-review-staff-feed">
    {!action ? status : null}
    <StaffReadState feed={feed} />
    {!feed.error ? feed.data?.items.map(row => {
      const visibility = row.isRestricted ? 'hidden' : row.isDeleted ? 'removed' : 'visible'
      return <StaffCard key={row.targetId} review={row.review}>
        <div className="reviews-actions">
          <Badge tone={row.isRestricted || row.isDeleted ? 'warning' : 'neutral'}>{t(visibility === 'removed' ? 'ui.visitReviews.removed' : `ui.restaurantReviews.${visibility}`)}</Badge>
          <span className="reviews-muted">{t('ui.visitReviews.restaurantReference', { id: row.restaurantId })}</span>
          {row.itemId ? <span className="reviews-muted">{t('ui.visitReviews.itemReference', { id: row.itemId })}</span> : null}
        </div>
        {row.reportCount ? <ReviewReports row={row} /> : null}
        <VisitReviewHistory row={row} />
        <div className="reviews-actions"><Button type="button" variant="secondary" disabled={operation.locked || feed.loading} onClick={() => { setReason(''); setAction(row) }}>
          <ShieldCheck size={16} aria-hidden="true" />{t(row.isRestricted ? 'ui.restaurantReviews.restore' : 'ui.restaurantReviews.hide')}
        </Button></div>
      </StaffCard>
    }) : null}
    <StaffMore feed={feed} disabled={operation.locked} />
    {action ? <VisitReviewReasonDialog title={t(action.isRestricted ? 'ui.restaurantReviews.restore' : 'ui.restaurantReviews.hide')}
      context={action.review.authorName} label={t('ui.visitReviews.reason')}
      action={t('ui.restaurantReviews.confirm')} reason={reason} setReason={setReason} busy={operation.busy}
      locked={operation.locked || feed.loading} limit={1000} onClose={() => setAction(null)} fallbackFocus={fallbackFocus} onSubmit={() => operation.start(action.restaurantId, {
        kind: 'moderate', targetId: action.targetId, expectedVersion: action.version, restricted: !action.isRestricted, reason: reason.trim(),
      })}>{status}</VisitReviewReasonDialog> : null}
  </div>
}

function StaffReadState({ feed }: { feed: VisitReviewStaffRead }) {
  if (feed.error) return <ReviewsReadState state="error" retry={() => void feed.reload().catch(() => {})} />
  if (!feed.data) return <ReviewsReadState state="loading" />
  return feed.data.items.length === 0 ? <ReviewsReadState state="empty" /> : null
}

function StaffMore({ feed, disabled = false }: { feed: VisitReviewStaffRead; disabled?: boolean }) {
  const { t } = useTranslation()
  return feed.data?.nextBeforeId ? <Button type="button" variant="secondary" disabled={disabled || feed.loading}
    onClick={() => void feed.more().catch(() => {})}>{t('ui.restaurantReviews.more')}</Button> : null
}

function ReviewReports({ row }: { row: VisitFeedbackAdminRow }) {
  const { t } = useTranslation(), [open, setOpen] = useState(false)
  return <details className="visit-review-reports" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{t('ui.restaurantReviews.reportCount', { count: row.reportCount })}</summary>
    {open ? <ReviewReportList restaurantId={row.restaurantId} targetId={row.targetId} /> : null}
  </details>
}

function ReviewReportList({ restaurantId, targetId }: { restaurantId: number; targetId: number }) {
  const feed = useReviewPages((signal, cursor?: number) => visitFeedbackApi.reports(restaurantId, targetId, signal, cursor), (r: ReviewReport) => r.id)
  return <><StaffReadState feed={feed} /><ul>
    {!feed.error ? feed.data?.items.map(row => <li key={row.id}><p>{row.reason}</p><time dateTime={row.createdAt}>{formatDateInBaku(row.createdAt)}</time></li>) : null}
  </ul><StaffMore feed={feed} /></>
}

function VisitReviewHistory({ row }: { row: VisitFeedbackAdminRow }) {
  const { t } = useTranslation(), [open, setOpen] = useState(false)
  return <details className="visit-review-reports visit-review-history" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{t('ui.restaurantReviews.history')}</summary>
    {open ? <VisitReviewHistoryList restaurantId={row.restaurantId} targetId={row.targetId} /> : null}
  </details>
}

function VisitReviewHistoryList({ restaurantId, targetId }: { restaurantId: number; targetId: number }) {
  const { t } = useTranslation()
  const feed = useReviewPages((signal, cursor?: string) => visitFeedbackApi.history(restaurantId, targetId, signal, cursor), (row: ReviewModerationHistory) => row.id)
  return <><StaffReadState feed={feed} /><ol>
    {!feed.error ? feed.data?.items.map(row => <li key={row.id}>
      <strong>{t(row.isRestricted ? 'ui.restaurantReviews.hidden' : 'ui.restaurantReviews.visible')}</strong>{' '}
      <time dateTime={row.at}>{formatDateInBaku(row.at)}</time><p>{row.reason}</p>
    </li>) : null}
  </ol><StaffMore feed={feed} /></>
}
