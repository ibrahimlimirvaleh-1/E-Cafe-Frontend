import { Clock3, LoaderCircle, RefreshCw, Table2, Users, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { ecafeApi, type OpenWalkInRequest, type WaiterTableSessionResponse, type WalkInTableOptionResponse } from '../../shared/api/ecafeApi'
import { ApiError, normalizeCaughtApiError, type ApiErrorDetail } from '../../shared/api/httpClient'
import type { PaginatedResponse } from '../../shared/api/responseUtils'
import { useAuth } from '../../shared/auth/AuthContext'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import { Button } from '../../shared/ui/Button'
import { TextField } from '../../shared/ui/FormField'
import { PaginationControls } from '../../shared/ui/PaginationControls'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { clearWalkInIntent, createWalkInIntent, matchesWalkInSession, readWalkInIntent, readWalkInTimeZone, saveWalkInIntent, walkInErrorKey, walkInStorageKey } from './walkInIntent'
import './walk-in.css'

type Props = { restaurantId: string; restaurantName: string; onClose: () => void; onCreated: (session: WaiterTableSessionResponse) => void }
type Feedback = { message: string; details: ApiErrorDetail[]; tone: 'warning' | 'danger' }

export function WalkInDialog({ restaurantId, restaurantName, onClose, onCreated }: Props) {
  const { t, i18n } = useTranslation()
  const { user, scopeRevision, isCurrentSession } = useAuth()
  const storageKey = walkInStorageKey(user?.userId || '', restaurantId)
  const [pending, setPending] = useState<OpenWalkInRequest | null>(() => readWalkInIntent(storageKey))
  const [savedTimeZone] = useState(() => readWalkInTimeZone(storageKey, pending?.requestId))
  const [people, setPeople] = useState(() => String(pending?.peopleCount || 2))
  const [count, setCount] = useState<number | null>(() => pending?.peopleCount || 2)
  const [pageNumber, setPageNumber] = useState(1)
  const [revision, setRevision] = useState(0)
  const [tables, setTables] = useState<PaginatedResponse<WalkInTableOptionResponse> | null>(null)
  const [selected, setSelected] = useState<WalkInTableOptionResponse | null>(null)
  const [consent, setConsent] = useState(false)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [listError, setListError] = useState('')
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const active = useRef(false), inFlight = useRef(false), post = useRef<AbortController | null>(null)
  const backdrop = useRef<HTMLDivElement>(null), dialog = useRef<HTMLElement>(null)
  const identity = `${user?.userId}:${restaurantId}:${scopeRevision}`
  const identityRef = useRef(identity); identityRef.current = identity
  const current = () => Boolean(active.current && identityRef.current === identity && user && isCurrentSession(user.userId, scopeRevision.split(':')[0], '4', restaurantId))
  const closeRef = useRef(onClose); closeRef.current = () => { if (!inFlight.current) onClose() }
  const validPeople = Number.isSafeInteger(Number(people)) && Number(people) > 0 && Number(people) <= 100 ? Number(people) : null

  useEffect(() => {
    active.current = true
    const previousFocus = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    const background = Array.from(document.body.children).filter(node => node !== backdrop.current) as HTMLElement[]
    const inert = background.map(node => node.inert)
    background.forEach(node => { node.inert = true })
    document.body.style.overflow = 'hidden'
    dialog.current?.querySelector<HTMLElement>('.walk-in-close')?.focus()
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); closeRef.current(); return }
      if (event.key !== 'Tab') return
      const controls = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]') || []).filter(node => node.getClientRects().length > 0)
      const first = controls[0], last = controls.at(-1)
      if (!first || !last) { event.preventDefault(); dialog.current?.focus() }
      else if (!controls.includes(document.activeElement as HTMLElement)) { event.preventDefault(); (event.shiftKey ? last : first).focus() }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', keyboard)
    return () => {
      active.current = false; post.current?.abort()
      document.removeEventListener('keydown', keyboard)
      background.forEach((node, index) => { node.inert = inert[index] })
      document.body.style.overflow = overflow
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setCount(validPeople), 250)
    return () => window.clearTimeout(timer)
  }, [validPeople])

  useEffect(() => {
    if (pending || !current()) return
    if (count === null) { setTables(null); setSelected(null); setConsent(false); setLoading(false); return }
    const controller = new AbortController()
    setLoading(true); setTables(null); setListError(''); setSelected(null); setConsent(false)
    void ecafeApi.tableSessions.walkInTables(restaurantId, count, pageNumber, controller.signal).then(result => {
      if (!current() || controller.signal.aborted) return
      if (pageNumber > Math.max(1, result.totalPages)) { setPageNumber(Math.max(1, result.totalPages)); return }
      setTables(result)
    }).catch(error => { if (current() && !controller.signal.aborted) setListError(normalizeCaughtApiError(error, t('ui.walkIn.loadFailed')).message) })
      .finally(() => { if (current() && !controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
    // Mutation intent is never replaced by an availability refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, pageNumber, revision, pending, restaurantId, identity, i18n.resolvedLanguage])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!current() || inFlight.current || (!pending && (!selected || !consent || count === null || count !== validPeople || loading || listError))) return
    inFlight.current = true
    if (typeof crypto.randomUUID !== 'function') { inFlight.current = false; setFeedback({ message: t('ui.walkIn.openFailed'), details: [], tone: 'danger' }); return }
    const request = pending || createWalkInIntent(selected!, count!)
    try { saveWalkInIntent(storageKey, request, selected?.timeZone || savedTimeZone || 'UTC') }
    catch { inFlight.current = false; setFeedback({ message: t('ui.walkIn.storageError'), details: [], tone: 'danger' }); return }
    setPending(request); setBusy(true); setFeedback(null)
    const controller = new AbortController(); post.current = controller
    const timer = window.setTimeout(() => controller.abort(), 20_000)
    try {
      const result = await ecafeApi.tableSessions.openWalkIn(restaurantId, request, controller.signal)
      if (!current()) return
      if (!matchesWalkInSession(result, restaurantId, request)) throw new Error(t('ui.walkIn.invalidResponse'))
      clearWalkInIntent(storageKey)
      onCreated(result)
    } catch (error) {
      if (!current()) return
      const key = walkInErrorKey(error)
      const definite = error instanceof ApiError && error.statusCode >= 400 && error.statusCode < 500 && error.statusCode !== 429
      const failure = normalizeCaughtApiError(error, t('ui.walkIn.openFailed'))
      if (definite) {
        clearWalkInIntent(storageKey); setPending(null); setSelected(null); setConsent(false); setRevision(value => value + 1)
        setFeedback({ message: key ? t(`ui.walkIn.${key}`) : failure.message, details: failure.details, tone: key === 'termsChanged' ? 'warning' : 'danger' })
      } else setFeedback({ message: t('ui.walkIn.unknown'), details: failure.details, tone: 'warning' })
    } finally {
      window.clearTimeout(timer)
      if (post.current === controller) post.current = null
      if (current()) { inFlight.current = false; setBusy(false) }
    }
  }

  const deadline = pending?.expectedMustVacateAt || selected?.mustVacateAt
  const timeZone = selected?.timeZone || savedTimeZone || tables?.items[0]?.timeZone || 'UTC'
  return createPortal(<div className="modal-backdrop walk-in-backdrop" ref={backdrop}>
    <section className="walk-in-dialog" role="dialog" aria-modal="true" aria-labelledby="walk-in-title" ref={dialog} tabIndex={-1}>
      <header className="walk-in-header"><div><span>{restaurantName}</span><h2 id="walk-in-title"><Table2 size={20} />{t('ui.walkIn.open')}</h2></div><button className="walk-in-close" type="button" disabled={busy} aria-label={t('ui.common.close')} onClick={onClose}><X size={20} /></button></header>
      <form className="walk-in-form" onSubmit={submit} aria-busy={busy}>
        <div className="walk-in-body">
          <div className="walk-in-filters"><TextField label={t('ui.walkIn.guests')} name="walkInPeople" type="number" inputMode="numeric" min={1} max={100} step={1} required disabled={Boolean(pending)} error={people !== '' && validPeople === null ? t('ui.walkIn.requestInvalid') : undefined} value={people} onChange={event => { setPeople(event.target.value); setPageNumber(1); setSelected(null); setConsent(false) }} />
            {!pending ? <Button type="button" variant="secondary" title={t('ui.walkIn.refresh')} aria-label={t('ui.walkIn.refresh')} disabled={loading || validPeople === null} onClick={() => { setConsent(false); setSelected(null); setRevision(value => value + 1) }}><RefreshCw size={18} /></Button> : null}</div>
          {pending ? <StatusMessage tone="warning" autoHideMs={false} dismissible={false}>{t('ui.walkIn.pending')}</StatusMessage> : <>
            <h3>{t('ui.walkIn.available')}</h3>
            {loading || validPeople !== count ? <p role="status" className="walk-in-muted">{t('ui.walkIn.loading')}</p> : null}
            {listError ? <StatusMessage tone="danger" autoHideMs={false}>{listError}</StatusMessage> : null}
            {!loading && tables && !listError && validPeople === count ? <>
              {!tables.items.length ? <p className="walk-in-empty">{t('ui.walkIn.empty')}</p> : <fieldset className="walk-in-options" aria-label={t('ui.walkIn.available')}>
                {tables.items.map(table => <label className={`walk-in-option${selected?.tableId === table.tableId ? ' is-selected' : ''}`} key={table.tableId}>
                  <input type="radio" name="walkInTable" value={table.tableId} checked={selected?.tableId === table.tableId} onChange={() => { setSelected(table); setConsent(false); setFeedback(null) }} />
                  <span><strong><Table2 size={17} />{table.tableName || t('ui.walkIn.table', { number: table.tableNo })}</strong><small><Users size={14} />{t('ui.walkIn.capacity', { count: table.capacity })}</small><small><Clock3 size={14} />{t('ui.walkIn.departBy')} <b>{formatReservationDateTime(table.mustVacateAt, table.timeZone)}</b></small></span>
                </label>)}
              </fieldset>}
              <PaginationControls ariaLabel={t('ui.walkIn.pages')} pageIndex={tables.pageIndex} pageSize={20} totalPages={tables.totalPages} totalCount={tables.totalCount} hasNextPage={tables.hasNextPage} hasPreviousPage={tables.hasPreviousPage} onPageChange={next => { setSelected(null); setConsent(false); setPageNumber(next) }} />
            </> : null}
          </>}
          {deadline ? <div className="walk-in-terms"><div><Clock3 size={18} /><span>{t('ui.walkIn.departBy')}<strong>{formatReservationDateTime(deadline, timeZone)}</strong><small>{timeZone}</small></span></div>
            {pending ? <p>{t('ui.walkIn.requestSummary', { table: pending.tableId, count: pending.peopleCount })}</p> : <label className="walk-in-consent"><input name="walkInConsent" type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} /><span>{t('ui.walkIn.consent')}</span></label>}
          </div> : null}
          {feedback ? <StatusMessage tone={feedback.tone} details={feedback.details} autoHideMs={false}>{feedback.message}</StatusMessage> : null}
        </div>
        <footer className="walk-in-footer"><Button type="button" variant="secondary" disabled={busy} onClick={onClose}>{t('ui.common.close')}</Button><Button type="submit" disabled={busy || (!pending && (!consent || !selected || loading || count !== validPeople || count === null))}>{busy ? <LoaderCircle size={17} className="walk-in-spinner" /> : pending ? <RefreshCw size={17} /> : <Table2 size={17} />}{t(busy ? 'ui.walkIn.opening' : pending ? 'ui.walkIn.retry' : 'ui.walkIn.open')}</Button></footer>
      </form>
    </section>
  </div>, document.body)
}
