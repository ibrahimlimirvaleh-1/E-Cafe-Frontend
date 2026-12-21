import { useEffect, useRef, useState } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { ApiError } from '../../shared/api/httpClient'
import { feedbackApi } from './feedbackApi'
import { feedbackThreadTitle } from './feedbackThreadTitle'
import { FeedbackOperationStatus } from './FeedbackOperationStatus'
import { FeedbackThreadView } from './FeedbackThreadView'
import { useFeedbackRefresh } from './useFeedbackRefresh'
import type { FeedbackRuntime } from './types/FeedbackRuntime'
import type { FeedbackPage } from './types/FeedbackPage'
import type { FeedbackThreadSummary } from './types/FeedbackThreadSummary'
import type { FeedbackStatus } from './types/FeedbackStatus'
import './feedback.css'

export function FeedbackInbox({ runtime, newRequest }: { runtime: FeedbackRuntime; newRequest?: () => void }) {
  const { t, i18n } = useTranslation(), [params, setParams] = useSearchParams(), { scope, operation } = runtime
  const [status, setStatus] = useState<FeedbackStatus | ''>(''), [unread, setUnread] = useState(false), [attempt, setAttempt] = useState(0)
  const [page, setPage] = useState<FeedbackPage<FeedbackThreadSummary> | null>(null), [busy, setBusy] = useState(true), [error, setError] = useState(false), [loadedKey, setLoadedKey] = useState<string | null>(null)
  const [threadBusy, setThreadBusy] = useState(false), [accessLost, setAccessLost] = useState(false)
  const refresh = useFeedbackRefresh(busy || threadBusy || runtime.loading)
  const request = useRef<AbortController | null>(null), owner = useRef(scope); owner.current = scope
  const rawId = params.get('threadId'), selected = rawId && /^[1-9]\d*$/.test(rawId) && Number(rawId) <= 2147483647 ? Number(rawId) : null
  const queryKey = `${scope.key}:${status}:${unread}:${runtime.language}`
  const epoch = `${queryKey}:${attempt}:${refresh}:${runtime.revision}`
  const currentKey = useRef(epoch); currentKey.current = epoch
  useEffect(() => {
    request.current?.abort()
    const controller = new AbortController(); request.current = controller; setError(false)
    if (runtime.error) { setPage(null); setLoadedKey(null) }
    if (!runtime.caps || runtime.error || runtime.loading) {
      setBusy(false)
      return () => controller.abort()
    }
    setBusy(true)
    void feedbackApi.list(owner.current, controller.signal, { status: status || undefined, unreadOnly: unread }).then(result => { if (!controller.signal.aborted && owner.current.current() && currentKey.current === epoch) { setPage(result); setLoadedKey(queryKey); setAccessLost(false) } }).catch(caught => { if (!controller.signal.aborted && owner.current.current() && currentKey.current === epoch) { setPage(null); setLoadedKey(null); setError(true); if (caught instanceof ApiError && [401, 403, 404].includes(caught.statusCode)) setAccessLost(true) } }).finally(() => { if (!controller.signal.aborted) setBusy(false) })
    return () => { controller.abort(); request.current?.abort() }
  }, [epoch, queryKey, runtime.caps, runtime.error, runtime.loading, status, unread])
  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => { if (!selected) setThreadBusy(false) }, [selected])
  async function more() {
    if (busy || runtime.loading || runtime.error || !scope.current() || !page?.hasMore || !page.cursor || loadedKey !== queryKey) return
    const controller = new AbortController(); request.current = controller; setBusy(true)
    try { const result = await feedbackApi.list(scope, controller.signal, { status: status || undefined, unreadOnly: unread, cursor: page.cursor }); if (!controller.signal.aborted && scope.current() && currentKey.current === epoch) setPage(old => old ? { ...result, items: [...old.items, ...result.items.filter(item => !old.items.some(existing => existing.id === item.id))] } : result) }
    catch (caught) { if (!controller.signal.aborted && scope.current() && currentKey.current === epoch) { setError(true); setPage(null); setLoadedKey(null); if (caught instanceof ApiError && [401, 403, 404].includes(caught.statusCode)) setAccessLost(true) } } finally { if (!controller.signal.aborted) setBusy(false) }
  }
  function select(id: number) { setParams(old => { const next = new URLSearchParams(old); next.set('threadId', String(id)); return next }) }
  const heading = scope.audience === 'customer' ? 'myRequests' : scope.audience === 'manager' ? 'managerInbox' : scope.audience === 'support' ? 'supportInbox' : 'oversight'
  const showList = loadedKey === queryKey && page && !error && !runtime.error && scope.current()
  return <main className="page feedback feedback-page">
    <header className="feedback-page-heading"><div><h1>{t(`ui.feedback.${heading}`)}</h1><p className="feedback-muted">{t(scope.audience === 'manager' ? 'ui.feedback.sharedInbox' : scope.audience === 'oversight' ? 'ui.feedback.readonlyExplanation' : 'ui.feedback.private')}</p></div>{newRequest ? <button className="ui-button ui-button-primary" type="button" onClick={newRequest} disabled={operation.locked || !runtime.caps?.canCreate}><Plus size={18} aria-hidden="true" />{t('ui.feedback.newRequest')}</button> : null}</header>
    {runtime.loading ? <p role="status">{t('ui.feedback.loading')}</p> : null}
    {runtime.error ? <div role="alert"><p>{t('ui.feedback.loadError')}</p><button type="button" className="feedback-link" onClick={runtime.refresh}>{t('ui.feedback.retry')}</button></div> : null}
    <FeedbackOperationStatus operation={operation} />
    {operation.pending?.threadId && operation.pending.threadId !== selected ? <button className="feedback-link" type="button" onClick={() => select(operation.pending!.threadId!)}>{t('ui.feedback.resume')}</button> : null}
    <div className="feedback-workspace">
      <section className="feedback-inbox" aria-label={t(`ui.feedback.${heading}`)} aria-busy={busy}>
        <div className="feedback-filters"><label><span>{t('ui.feedback.allStates')}</span><select value={status} onChange={event => setStatus(event.target.value as FeedbackStatus | '')}><option value="">{t('ui.feedback.allStates')}</option>{(['new', 'active', 'resolved'] as const).map(value => <option key={value} value={value}>{t(`ui.feedback.${value}`)}</option>)}</select></label>{scope.audience !== 'oversight' ? <label className="feedback-checkbox"><input type="checkbox" checked={unread} onChange={event => setUnread(event.target.checked)} /><span>{t('ui.feedback.unreadOnly')}</span></label> : null}<button type="button" className="feedback-icon" aria-label={t('ui.feedback.refresh')} disabled={busy || runtime.loading || runtime.error || !runtime.caps} onClick={() => setAttempt(value => value + 1)}><RefreshCw size={18} aria-hidden="true" /></button></div>
        {busy ? <p role="status" className={showList ? 'feedback-refresh-status' : undefined}>{t('ui.feedback.loading')}</p> : null}
        {error ? <div role="alert"><p>{t('ui.feedback.loadError')}</p><button type="button" className="feedback-link" disabled={busy} onClick={() => setAttempt(value => value + 1)}>{t('ui.feedback.retry')}</button></div> : null}
        {showList ? <><ul className="feedback-thread-list">{page.items.map(item => <li key={item.id}><button type="button" aria-current={selected === item.id ? 'true' : undefined} onClick={() => select(item.id)}><div><strong>{feedbackThreadTitle(item, t)}</strong><span className={`feedback-status is-${item.status}`}>{t(`ui.feedback.${item.status}`)}</span></div><p>{item.preview}</p><footer><time dateTime={item.updatedAtUtc}>{new Date(item.updatedAtUtc).toLocaleString(i18n.language)}</time>{item.unreadCount > 0 ? <span className="feedback-unread" aria-label={t('ui.feedback.newMessages', { count: item.unreadCount })}>{item.unreadCount}</span> : null}</footer></button></li>)}</ul>{!page.items.length ? <p className="feedback-empty">{t('ui.feedback.empty')}</p> : null}{page.hasMore ? <button className="feedback-link" type="button" disabled={busy} onClick={() => void more()}>{t('ui.feedback.more')}</button> : null}</> : null}
      </section>
      {selected ? <FeedbackThreadView key={`${scope.key}:${selected}:${runtime.language}`} runtime={{ ...runtime, error: runtime.error || accessLost, revision: `${runtime.revision}:${attempt}:${refresh}` }} id={selected} onLoadingChange={setThreadBusy} /> : rawId && !selected ? <p role="alert">{t('ui.feedback.accessLost')}</p> : <section className="feedback-empty"><p>{t('ui.feedback.noMessages')}</p></section>}
    </div>
  </main>
}
