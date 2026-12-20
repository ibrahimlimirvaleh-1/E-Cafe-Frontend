import { useEffect, useRef, useState } from 'react'
import { CheckCheck, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ApiError } from '../../shared/api/httpClient'
import { feedbackApi } from './feedbackApi'
import { feedbackThreadTitle } from './feedbackThreadTitle'
import { FeedbackEntryImage } from './FeedbackEntryImage'
import { FeedbackConversationComposer } from './FeedbackConversationComposer'
import type { FeedbackRuntime } from './types/FeedbackRuntime'
import type { FeedbackThread } from './types/FeedbackThread'
import type { FeedbackEntry } from './types/FeedbackEntry'
import type { FeedbackPage } from './types/FeedbackPage'
import type { FeedbackMessageDraft } from './types/FeedbackMessageDraft'

export function FeedbackThreadView({ runtime, id }: { runtime: FeedbackRuntime; id: number }) {
  const { t, i18n } = useTranslation(), { scope, operation } = runtime
  const [thread, setThread] = useState<FeedbackThread | null>(null), [page, setPage] = useState<FeedbackPage<FeedbackEntry, number> | null>(null)
  const [attempt, setAttempt] = useState(0), [loading, setLoading] = useState(true), [error, setError] = useState<string | null>(null), [moreBusy, setMoreBusy] = useState(false), [readBusy, setReadBusy] = useState(false), [readError, setReadError] = useState(false)
  const [draft, setDraft] = useState<FeedbackMessageDraft>({ body: '', reason: '', file: null, imageFileId: null })
  const read = useRef<AbortController | null>(null), moreRequest = useRef<AbortController | null>(null), owner = useRef(scope); owner.current = scope
  const epoch = `${runtime.revision}:${attempt}`, lastRequested = useRef(epoch), [loadedEpoch, setLoadedEpoch] = useState<string | null>(null)
  lastRequested.current = epoch
  const available = !loading && !error && loadedEpoch === epoch && Boolean(runtime.caps) && !runtime.loading && !runtime.error
  useEffect(() => {
    read.current?.abort()
    const controller = new AbortController(); read.current = controller; moreRequest.current?.abort()
    setLoading(true); setError(null); setPage(null); setReadError(false); setReadBusy(false); setMoreBusy(false)
    if (!runtime.caps || runtime.loading || runtime.error) return () => controller.abort()
    void (async () => {
      const info = await feedbackApi.thread(owner.current, id, controller.signal)
      const entries = await feedbackApi.entries(owner.current, id, 0, controller.signal)
      if (controller.signal.aborted || !owner.current.current()) return
      setThread(info); setPage(entries); setLoadedEpoch(epoch)
    })().catch(caught => { if (!controller.signal.aborted && owner.current.current()) { setThread(null); setError(caught instanceof ApiError && [401, 403, 404].includes(caught.statusCode) ? 'accessLost' : 'loadError') } }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [id, epoch, runtime.caps, runtime.loading, runtime.error])
  useEffect(() => () => { read.current?.abort(); moreRequest.current?.abort() }, [])
  async function more() {
    if (moreBusy || !available || !page?.hasMore || page.cursor === null) return
    const controller = new AbortController(); moreRequest.current = controller; setMoreBusy(true)
    try { const result = await feedbackApi.entries(scope, id, page.cursor, controller.signal); if (!controller.signal.aborted && scope.current() && lastRequested.current === epoch) setPage(old => old ? { ...result, items: [...old.items, ...result.items.filter(item => !old.items.some(existing => existing.id === item.id))] } : result) }
    catch { if (!controller.signal.aborted && scope.current()) setError('loadError') }
    finally { if (!controller.signal.aborted) setMoreBusy(false) }
  }
  async function markRead() {
    const upTo = page?.items.at(-1)?.sequence
    if (!available || readBusy || !thread?.capabilities.canMarkRead || !upTo) return
    const controller = new AbortController(); moreRequest.current = controller; setReadBusy(true); setReadError(false)
    try { await feedbackApi.markRead(scope, id, upTo, controller.signal); if (!controller.signal.aborted && scope.current()) runtime.refresh() }
    catch { if (!controller.signal.aborted && scope.current()) setReadError(true) }
    finally { if (!controller.signal.aborted) setReadBusy(false) }
  }
  async function reviewLatest() {
    if (operation.busy) return
    const controller = new AbortController(); read.current?.abort(); read.current = controller; setLoading(true); setError(null)
    try {
      const info = await feedbackApi.thread(scope, id, controller.signal), entries = await feedbackApi.entries(scope, id, 0, controller.signal)
      if (!controller.signal.aborted && scope.current()) { setThread(info); setPage(entries); setLoadedEpoch(epoch); operation.acceptLatest() }
    } catch { if (!controller.signal.aborted && scope.current()) { setThread(null); setError('loadError') } }
    finally { if (!controller.signal.aborted) setLoading(false) }
  }
  return <section className="feedback-conversation" aria-label={t('ui.feedback.history')} aria-busy={loading}>
    <header className="feedback-conversation-header"><div><h2>{available && thread ? feedbackThreadTitle(thread, t) : t('ui.feedback.history')}</h2>{thread && available ? <span className={`feedback-status is-${thread.status}`}>{t(`ui.feedback.${thread.status}`)}</span> : null}</div><button type="button" className="feedback-icon" aria-label={t('ui.feedback.refresh')} disabled={loading || moreBusy || readBusy} onClick={() => setAttempt(value => value + 1)}><RefreshCw size={18} aria-hidden="true" /></button></header>
    {scope.audience === 'oversight' ? <aside className="feedback-readonly"><strong>{t('ui.feedback.readonly')}</strong><p>{t('ui.feedback.readonlyExplanation')}</p></aside> : null}
    {loading ? <p role="status">{t('ui.feedback.loading')}</p> : null}
    {error ? <div role="alert"><p>{t(`ui.feedback.${error}`)}</p><button type="button" className="feedback-link" onClick={() => setAttempt(value => value + 1)}>{t('ui.feedback.retry')}</button></div> : null}
    {available && page ? <>
      <ol className="feedback-history">{page.items.map(entry => <li key={entry.id} className={`feedback-message ${entry.isMine ? 'is-mine' : ''} is-${entry.kind}`}><header><strong>{t(`ui.feedback.${entry.authorKind === 'support' ? 'administrator' : entry.authorKind}`)}</strong><time dateTime={entry.createdAtUtc}>{new Date(entry.createdAtUtc).toLocaleString(i18n.language)}</time></header>{entry.kind !== 'message' ? <small>{t(`ui.feedback.${entry.kind === 'resolution' ? 'resolution' : 'reopen'}`)}</small> : null}<p>{entry.body}</p>{entry.imageUrl ? <FeedbackEntryImage scope={scope} threadId={id} entry={entry} /> : null}</li>)}</ol>
      {page.hasMore ? <button type="button" className="feedback-link" disabled={moreBusy} onClick={() => void more()}>{t(moreBusy ? 'ui.feedback.loading' : 'ui.feedback.more')}</button> : null}
      {thread?.capabilities.canMarkRead && thread.unreadCount > 0 && page.items.length ? <button type="button" className="feedback-link" disabled={readBusy || moreBusy} onClick={() => void markRead()}><CheckCheck size={18} aria-hidden="true" />{t('ui.feedback.markRead')}</button> : null}
      {readError ? <p role="alert">{t('ui.feedback.readFailed')}</p> : null}
      {thread?.recordId && thread.recordKind ? <p className="feedback-muted">{t(`ui.feedback.${thread.recordKind}`)} #{thread.recordId}</p> : null}
    </> : null}
    {operation.phase === 'conflict' ? <button type="button" className="feedback-link" disabled={loading} onClick={() => void reviewLatest()}>{t('ui.feedback.viewLatest')}</button> : null}
    {thread ? <FeedbackConversationComposer runtime={runtime} thread={thread} available={available} draft={draft} onChange={setDraft} /> : null}
  </section>
}
