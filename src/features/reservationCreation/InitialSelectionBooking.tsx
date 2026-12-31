import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, Check, RefreshCw, ShieldCheck } from 'lucide-react'
import { useAuth } from '../../shared/auth/AuthContext'
import { ecafeApi } from '../../shared/api/ecafeApi'
import { useWorkspaceOrderRead } from '../workspaceOrders/useWorkspaceOrderRead'
import { preselectionApi } from '../preselection/preselectionApi'
import { isAvailabilityBookable, getAvailabilityMessage } from '../menu/reservationAvailability'
import { parseSeatingDeadline } from '../menu/reservationLocalTime'
import { ReservationStepper } from '../menu/ReservationStepper'
import { ReservationBookingFacts } from '../menu/ReservationBookingFacts'
import { SelectionRows } from '../reservationSelection/SelectionRows'
import { PageHeader } from '../../shared/ui/PageHeader'
import { Button } from '../../shared/ui/Button'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import { initialSelectionApi } from './initialSelectionApi'
import { initialSelectionDraftKey } from './initialSelectionIntent'
import { parseInitialDraftItems, selectionNoteLimit } from './initialSelectionContracts'
import { useInitialSelectionCreation } from './useInitialSelectionCreation'
import { SelectionProductPicker } from './SelectionProductPicker'
import type { SelectionDraftLine } from '../reservationSelection/types/SelectionDraftLine'
import type { InitialSelectionBookingProps } from './types/InitialSelectionBookingProps'
import { RoleIds } from '../../shared/auth/authz'
import type { TableAvailabilityResponse } from '../../shared/api/ecafeApi'
import '../reservationSelection/reservation-selection.css'

export function InitialSelectionBooking({ scope, onClose }: InitialSelectionBookingProps) {
  const auth = useAuth(), { t, i18n } = useTranslation(), tr = (k: string) => t('ui.reservationCreate.' + k), navigate = useNavigate(), epoch = auth.scopeRevision.split(':')[0]
  const draftKey = initialSelectionDraftKey(scope)
  const [initial] = useState(() => { try { const raw = sessionStorage.getItem(draftKey); return { items: raw === null ? [] : parseInitialDraftItems(JSON.parse(raw)), error: false } } catch { return { items: [], error: true } } })
  const [draft, setDraft] = useState<SelectionDraftLine[]>(initial.items), [storageError, setStorageError] = useState(initial.error), [revision, setRevision] = useState(0), [category, setCategory] = useState('all')
  const [review, setReview] = useState(false), [limitedAccepted, setLimitedAccepted] = useState(false), [reviewMeta, setReviewMeta] = useState<{ deposit: number; deadline: number | null } | null>(null)
  const [checking, setChecking] = useState(false), [pageError, setPageError] = useState('')
  const mounted = useRef(false), checkOwner = useRef<symbol | null>(null), checkAbort = useRef<AbortController | null>(null), reviewHeading = useRef<HTMLHeadingElement>(null)
  const root = useRef<HTMLElement>(null), wasReview = useRef(false)
  const capability = useWorkspaceOrderRead(`initial-selection-cap:${scope.restaurantId}`, true, revision, signal => preselectionApi.availability(scope.restaurantId, signal))
  const selectionDisabled = capability.data?.canCreateSelection === false
  const menu = useWorkspaceOrderRead(`initial-selection-menu:${scope.restaurantId}:${i18n.language}`, !selectionDisabled, revision, signal => initialSelectionApi.menu(scope.restaurantId, signal))
  const tables = useWorkspaceOrderRead(`initial-selection-table:${scope.restaurantId}:${scope.reservedAt}`, true, revision, signal => ecafeApi.tables.checkAvailability(String(scope.restaurantId), scope.reservedAt, signal))
  const creation = useInitialSelectionCreation(scope, receipt => { try { sessionStorage.removeItem(draftKey) } catch { /* Cleanup is not a persistence failure. */ }; navigate(`/confirmation?reservationId=${receipt.reservationId}`, { replace: true }) }, () => { setRevision(v => v + 1); setReview(false); setLimitedAccepted(false) })
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; checkOwner.current = null; checkAbort.current?.abort() } }, [])
  useEffect(() => { if (review) reviewHeading.current?.focus({ preventScroll: true }); else if (wasReview.current) root.current?.querySelector<HTMLElement>('[data-review-selection]')?.focus({ preventScroll: true }); wasReview.current = review }, [review])
  const current = () => mounted.current && auth.isCurrentSession(scope.userId, epoch, RoleIds.Customer, '')
  const allowed = Boolean(capability.data?.enabled && capability.data.ready && capability.data.canCreateSelection && !capability.error && !capability.loading && !capability.refreshing)
  const items = menu.data || [], missing = draft.filter(l => !items.some(item => item.itemId === l.itemId)), total = draft.reduce((sum, l) => sum + (items.find(item => item.itemId === l.itemId)?.price || 0) * l.quantity, 0)
  const busy = checking || creation.busy, locked = busy || creation.phase !== 'idle'
  const table = tables.data?.tables.find(item => item.id === String(scope.tableId)), deposit = tables.data?.depositAmount
  const deadline = parseSeatingDeadline(table?.mustVacateAt)
  const metadata = typeof deposit === 'number' && Number.isFinite(deposit) && deposit >= 0 && table && table.status === 'Available' && table.capacity >= scope.peopleCount && isAvailabilityBookable(tables.data!) && deadline !== undefined ? { deposit, deadline } : null
  const categories = [...new Map(items.map(item => [item.categoryId, { id: item.categoryId, name: item.categoryName }])).values()]
  const canReview = allowed && !menu.error && !menu.loading && !menu.refreshing && metadata && !tables.error && !tables.loading && !tables.refreshing && !missing.length && draft.length > 0 && !storageError && !locked
  function change(value: SelectionDraftLine[]) {
    if (locked || !allowed) return
    try { const checked = parseInitialDraftItems(value); sessionStorage.setItem(draftKey, JSON.stringify(checked)); setDraft(checked); setStorageError(false); setReview(false); setPageError('') } catch { setStorageError(true) }
  }
  function removeMissing(itemId: number) {
    if (locked) return
    try { const next = draft.filter(d => d.itemId !== itemId); sessionStorage.setItem(draftKey, JSON.stringify(next)); setDraft(next); setStorageError(false); setReview(false) } catch { setStorageError(true) }
  }
  async function confirm() {
    if (!canReview || !review || !reviewMeta || (reviewMeta.deadline !== null && !limitedAccepted) || checkOwner.current) return
    const owner = Symbol(), controller = new AbortController(); checkOwner.current = owner; checkAbort.current = controller; setChecking(true); setPageError('')
    const active = () => current() && checkOwner.current === owner && !controller.signal.aborted
    try {
      const cap = await preselectionApi.availability(scope.restaurantId, controller.signal)
      if (!active()) return
      if (!cap.canCreateSelection || !cap.enabled || !cap.ready) { setRevision(v => v + 1); setReview(false); setPageError(tr('disabled')); return }
      const availability: TableAvailabilityResponse = await ecafeApi.tables.checkAvailability(String(scope.restaurantId), scope.reservedAt, controller.signal)
      if (!active()) return
      const fresh = availability.tables.find(item => item.id === String(scope.tableId))
      const freshDeadline = parseSeatingDeadline(fresh?.mustVacateAt)
      if (!isAvailabilityBookable(availability) || !fresh || fresh.status !== 'Available' || fresh.capacity < scope.peopleCount || availability.depositAmount === undefined || freshDeadline === undefined) { setReview(false); setRevision(v => v + 1); setPageError(isAvailabilityBookable(availability) ? tr('invalidBooking') : getAvailabilityMessage(availability)); return }
      if (availability.depositAmount !== reviewMeta.deposit || freshDeadline !== reviewMeta.deadline) { setReview(false); setLimitedAccepted(false); setRevision(v => v + 1); setPageError(tr('termsChanged')); return }
      creation.create({ tableId: scope.tableId, reservedAt: scope.reservedAt, peopleCount: scope.peopleCount, note: null, acceptsLimitedSeating: reviewMeta.deadline !== null && limitedAccepted, expectedDepositAmount: reviewMeta.deposit, preselectionItems: draft })
    } catch { if (active()) setPageError(tr('failed')) }
    finally { if (checkOwner.current === owner) { checkOwner.current = null; checkAbort.current = null; if (current()) setChecking(false) } }
  }
  const back = new URLSearchParams({ reservedAt: scope.reservedAt, peopleCount: String(scope.peopleCount), tableId: String(scope.tableId) })
  const lines = draft.flatMap(l => { const item = items.find(i => i.itemId === l.itemId); return item ? [{ ...l, name: item.name, initialUnitPrice: item.price, excluded: false, lineAmount: item.price * l.quantity }] : [] })
  const limitedDeadline = reviewMeta?.deadline ?? null
  const Container = onClose ? 'section' : 'main'
  return <Container ref={root} className="page reservation-menu-page reservation-selection-create" onKeyDown={event => { if (!onClose && event.key === 'Escape' && review && !busy && creation.phase === 'idle') { event.preventDefault(); setReview(false) } }}>
    {!onClose ? <>
      <Link className="preselection-back" to={`/restaurants/${scope.restaurantId}/tables?${back}`}><ArrowLeft size={16} />{t('ui.preselection.backToTables')}</Link>
      <ReservationStepper activeStep={3} />
      <PageHeader eyebrow={allowed ? tr('optional') : undefined} title={allowed ? tr('title') : t('ui.preselection.menuTitle')} />
    </> : null}
    {!allowed ? <StatusMessage tone="info" autoHideMs={false} dismissible={false}>{t(capability.loading ? 'ui.preselection.loading' : capability.data && !capability.data.ready ? 'ui.preselection.notReady' : 'ui.reservationCreate.disabled')}</StatusMessage> : null}
    {menu.error || capability.error || tables.error ? <StatusMessage tone="danger" autoHideMs={false} dismissible={false}>{tr('loadFailed')}<Button type="button" variant="secondary" disabled={busy} onClick={() => setRevision(v => v + 1)}><RefreshCw size={16} />{tr('refresh')}</Button></StatusMessage> : null}
    {tables.data && !tables.loading && !tables.refreshing && !tables.error && !metadata ? <StatusMessage tone="warning" autoHideMs={false} dismissible={false}>{tr('invalidBooking')}</StatusMessage> : null}
    {storageError ? <StatusMessage tone="danger" autoHideMs={false} dismissible={false}>{tr('storageUnavailable')}</StatusMessage> : null}
    {pageError || creation.errorKey && creation.phase !== 'unknown' ? <StatusMessage tone="danger" autoHideMs={false} dismissible={false}>{pageError || tr(creation.errorKey)}</StatusMessage> : null}
    {creation.phase === 'unknown' ? <StatusMessage tone="warning" autoHideMs={false} dismissible={false}><p>{tr(busy ? 'saving' : 'unknown')}</p>{!busy ? <div className="selection-actions"><Button type="button" variant="secondary" onClick={creation.check}>{tr('check')}</Button>{creation.canRetry && !selectionDisabled ? <Button type="button" onClick={creation.retry}>{tr('retry')}</Button> : null}</div> : null}</StatusMessage> : null}
    {selectionDisabled && creation.phase === 'idle' && !busy ? <div className="selection-create-actions">{onClose
      ? <Button type="button" variant="secondary" onClick={onClose}>{tr('withoutProducts')}</Button>
      : <><Link className="ui-button ui-button-secondary" to={`/restaurants/${scope.restaurantId}/tables?${back}`}>{tr('withoutProducts')}</Link>
        <Link className="ui-button ui-button-secondary" to={`/restaurants/${scope.restaurantId}/menu`}>{t('ui.preselection.menuTitle')}</Link></>}</div> : null}
    {menu.loading ? <p role="status">{tr('loading')}</p> : null}
    {!selectionDisabled ? <div className="selection-create-layout"><section>
      {review ? <section className="selection-create-review"><h2 ref={reviewHeading} tabIndex={-1}>{tr('review')}</h2><SelectionRows lines={lines} /><p className="selection-hint">{tr('priceHint')}</p>{limitedDeadline !== null ? <label className="selection-limited-consent"><input type="checkbox" checked={limitedAccepted} disabled={locked} onChange={event => setLimitedAccepted(event.target.checked)} /><span>{t('ui.reservationCreate.limitedUntil', { time: formatReservationDateTime(new Date(limitedDeadline).toISOString(), tables.data?.restaurantTimeZone) })}</span></label> : null}<div className="selection-actions"><Button type="button" variant="secondary" disabled={locked} onClick={() => setReview(false)}>{tr('back')}</Button><Button type="button" disabled={!canReview || (limitedDeadline !== null && !limitedAccepted)} onClick={() => void confirm()}><Check size={16} />{tr(busy ? 'saving' : 'save')}</Button></div></section> : <><div className="category-tabs"><button type="button" className={category === 'all' ? 'active' : ''} onClick={() => setCategory('all')}>{t('ui.pages.customer.menu_selection_page.hamisi_fba8f8')}</button>{categories.map(c => <button key={c.id} type="button" className={category === c.id ? 'active' : ''} onClick={() => setCategory(c.id)}>{c.name}</button>)}</div><SelectionProductPicker items={items.filter(item => category === 'all' || item.categoryId === category)} draft={draft} readOnly={!allowed} disabled={locked} maxNoteLength={selectionNoteLimit} onChange={change} />{missing.map(l => <div className="selection-create-missing" key={l.itemId}><span>#{l.itemId} · {tr('unavailable')}</span><Button type="button" variant="secondary" disabled={locked} onClick={() => removeMissing(l.itemId)}>{tr('remove')}</Button></div>)}</>}
    </section><aside className="selection-create-summary"><h2>{tr('summary')}</h2>
      <ReservationBookingFacts reservedAt={scope.reservedAt} timeZone={tables.data?.restaurantTimeZone} peopleCount={scope.peopleCount}
        tableName={table ? table.name || table.number : undefined} depositAmount={!tables.error && !tables.loading && !tables.refreshing ? metadata?.deposit : undefined} />
      <dl className="selection-create-ledger">{lines.map(l => <div key={l.itemId}><dt>{l.name} × {l.quantity}</dt><dd>{l.lineAmount.toFixed(2)} AZN</dd></div>)}</dl><div className="selection-total"><span>{tr('total')}</span><strong>{total.toFixed(2)} AZN</strong></div><p className="selection-hint">{tr('priceHint')}</p><p className="selection-hint">{tr('depositHint')}</p><p className="selection-hint"><ShieldCheck size={17} />{tr('noOrder')}</p>
      {draft.length ? <p className="selection-hint">{tr('unsaved')}</p> : null}
      <div className="selection-create-actions">
        {!review && allowed ? <Button data-review-selection type="button" disabled={!canReview} onClick={() => { if (metadata) { setReviewMeta(metadata); setReview(true); setLimitedAccepted(false); setPageError('') } }}>{tr('review')}</Button> : null}
        {creation.phase === 'idle' && !busy ? onClose
          ? <Button type="button" variant="secondary" onClick={onClose}>{tr('withoutProducts')}</Button>
          : <Link className="ui-button ui-button-secondary" to={`/restaurants/${scope.restaurantId}/tables?${back}`}>{tr('withoutProducts')}</Link> : null}
      </div>
    </aside></div> : null}
  </Container>
}
