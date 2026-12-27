import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import { reviewApi } from './reviewApi'
import { useReviewPages } from './useReviewPages'
import { useReviewOperation } from './useReviewOperation'
import { useReviewReactions } from './useReviewReactions'
import { usePublicReviewRefresh } from './usePublicReviewRefresh'
import { ReviewOperationStatus } from './ReviewOperationStatus'
import { ReviewSummary } from './ReviewSummary'
import { ReviewsList } from './ReviewsList'
import { ReviewsReadState } from './ReviewsReadState'
import { OwnReviewComposer } from './OwnReviewComposer'
import type { PublicReview } from './types/PublicReview'
import type { PublicReviewPage } from './types/PublicReviewPage'
import type { ReviewVisit } from './types/ReviewVisit'
import type { CustomerReviewPage } from './types/CustomerReviewPage'
import type { ReviewSummaryData } from './types/ReviewSummaryData'
import type { ReviewScope } from './types/ReviewScope'
import type { ReviewIntent } from './types/ReviewIntent'

export function CustomerRestaurantReviews({ restaurantId, restaurantName, scope, onSummary }: { restaurantId: number; restaurantName?: string; scope: ReviewScope; onSummary?: (summary: ReviewSummaryData | null) => void }) {
  const { t } = useTranslation(), id = useId(), [selectedId, setSelectedId] = useState(0), selectedRef = useRef(0)
  selectedRef.current = selectedId
  const [offPageVisit, setOffPageVisit] = useState<ReviewVisit | null>(null), selectedCache = useRef<ReviewVisit | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [mode, setMode] = useState<'text' | 'rating' | null>(null)
  const visitControl = useRef<HTMLSelectElement>(null), restoreVisitFocus = useRef(false)
  useEffect(() => { if (restoreVisitFocus.current) { restoreVisitFocus.current = false; visitControl.current?.focus() } }, [selectedId])
  const feed = useReviewPages<PublicReview, number, PublicReviewPage>((signal, cursor) => reviewApi.publicPage(restaurantId, signal, cursor), row => row.id)
  const visits = useReviewPages<ReviewVisit, number, CustomerReviewPage>(async (signal, cursor) => { const page = await reviewApi.customer(restaurantId, signal, cursor); return { ...page.visits, canInteract: page.canInteract, maxCommentLength: page.maxCommentLength } }, row => row.visitId)
  const cachedContext = useRef<CustomerReviewPage | null>(null)
  if (visits.data) cachedContext.current = visits.data
  const context = visits.data ?? cachedContext.current
  const reactions = useReviewReactions(scope, feed.data)
  const refreshController = useRef<AbortController | null>(null)
  useEffect(() => () => refreshController.current?.abort(), [])
  async function refresh(signal?: AbortSignal, intent?: ReviewIntent) {
    if (intent?.kind === 'like' && signal && await reactions.refreshOne(intent.targetId, signal)) return
    refreshController.current?.abort()
    const controller = new AbortController(); refreshController.current = controller
    setRefreshing(true)
    const cancel = () => controller.abort(signal?.reason)
    if (signal?.aborted) cancel(); else signal?.addEventListener('abort', cancel, { once: true })
    try {
    const [publicPage, own] = await Promise.all([feed.reload(controller.signal), visits.reload(controller.signal)])
    const target = selectedRef.current
    let outsidePage: ReviewVisit | undefined
    if (target && !own.items.some(row => row.visitId === target)) {
      const page = await reviewApi.customer(restaurantId, controller.signal, target === 2147483647 ? undefined : target + 1)
      outsidePage = page.visits.items.find(row => row.visitId === target)
    }
    if (controller.signal.aborted || !scope.current()) throw new DOMException('Review scope changed', 'AbortError')
    setOffPageVisit(outsidePage ?? null)
    await reactions.load(publicPage, controller.signal)
    } finally { signal?.removeEventListener('abort', cancel); if (refreshController.current === controller && !controller.signal.aborted) setRefreshing(false) }
  }
  const operation = useReviewOperation(scope, refresh)
  usePublicReviewRefresh(restaurantId, () => refresh(), operation.busy)
  useEffect(() => { onSummary?.(!feed.loading && !feed.error ? feed.data?.summary ?? null : null) }, [feed.data, feed.loading, feed.error])
  const listedVisit = visits.data?.items.find(row => row.visitId === selectedId)
  const fallbackVisit = offPageVisit?.visitId === selectedId ? offPageVisit : null
  const cachedVisit = (visits.loading || visits.error || refreshing) && selectedCache.current?.visitId === selectedId
    ? selectedCache.current : null
  const candidate = listedVisit ?? fallbackVisit ?? cachedVisit
  const selected = candidate?.eligibilityCode === 'AccountOpen' ? null : candidate
  selectedCache.current = candidate
  const selectableVisits = context?.items.filter(row => row.eligibilityCode !== 'AccountOpen') ?? []
  const firstSelectableId = selectableVisits[0]?.visitId ?? 0
  useEffect(() => {
    if (offPageVisit && listedVisit?.visitId === offPageVisit.visitId) setOffPageVisit(null)
    if (selected || visits.loading || visits.error || refreshing) return
    setMode(null)
    setSelectedId(firstSelectableId)
  }, [offPageVisit, listedVisit, selected, firstSelectableId, visits.loading, visits.error, refreshing])
  const visitLabel = (row: ReviewVisit) => formatReservationDateTime(row.closedAt || row.openedAt)
  const visitPicker = selected || selectableVisits.length ? <div className="review-visit-context"><label htmlFor={`${id}-visit`}>{t('ui.restaurantReviews.yourVisit')}</label><select ref={visitControl} id={`${id}-visit`} value={selectedId} disabled={visits.loading || operation.locked || operation.busy} onChange={event => { restoreVisitFocus.current = true; setMode(null); setSelectedId(Number(event.target.value)); setOffPageVisit(null) }}>
    {selected && !selectableVisits.some(row => row.visitId === selected.visitId) ? <option value={selected.visitId}>{visitLabel(selected)}</option> : null}
    {selectableVisits.map(row => <option key={row.visitId} value={row.visitId}>{visitLabel(row)}</option>)}
  </select></div> : null
  const emptyVisitMessage = context?.items.some(row => row.eligibilityCode === 'AccountOpen') ? 'eligibility.AccountOpen' : 'noVisits'
  return <div className="reviews-columns reviews-public-layout"><aside><ReviewSummary average={feed.loading || feed.error ? null : feed.data?.summary.average ?? null} count={feed.loading || feed.error ? null : feed.data?.summary.count ?? null} />
    <div className="reviews-visit-panel" aria-busy={visits.loading}>
      {!context ? <ReviewsReadState state={visits.error ? 'error' : 'loading'} retry={() => void visits.reload().catch(() => {})} /> : <>
        {!mode ? visitPicker || <p className="reviews-muted">{t(`ui.restaurantReviews.${emptyVisitMessage}`)}</p> : null}
        {visits.error ? <ReviewsReadState state="error" retry={() => void refresh().catch(() => {})} /> : null}
        {selected ? <OwnReviewComposer key={selected.visitId} restaurantId={restaurantId} restaurantName={restaurantName} visit={selected} canInteract={Boolean(context.canInteract && !visits.loading && !visits.error && !refreshing)} maxCommentLength={context.maxCommentLength} operation={operation} refresh={() => refresh()} mode={mode} setMode={setMode} visitPicker={visitPicker} /> : null}
        {context.nextBeforeId ? <Button type="button" variant="ghost" disabled={visits.loading || refreshing || operation.locked} onClick={() => void visits.more().catch(() => {})}><ChevronDown size={16} aria-hidden="true" />{t('ui.restaurantReviews.moreVisits')}</Button> : null}
      </>}
    </div>{!mode ? <ReviewOperationStatus operation={operation} /> : null}
  </aside><div>{reactions.error ? <div className="reviews-error" role="alert">{t('ui.restaurantReviews.reactionsFailed')} <Button type="button" variant="ghost" disabled={operation.busy} onClick={reactions.retry}>{t('ui.restaurantReviews.retry')}</Button></div> : null}
    <ReviewsList {...feed} retry={() => void refresh().catch(() => {})} more={() => void feed.more().catch(() => {})} reactions={reactions.data} locked={operation.locked || operation.busy}
      like={row => { const reaction = reactions.get(row.id); if (!feed.loading && reaction?.canLike) operation.start({ kind: 'like', restaurantId, targetId: row.id, expectedVersion: reaction.version, liked: !reaction.liked }) }} />
    {operation.phase === 'conflict' ? <Button type="button" variant="secondary" onClick={() => void refresh().then(() => operation.acceptLatest()).catch(() => {})}>{t('ui.restaurantReviews.viewLatest')}</Button> : null}
  </div></div>
}
