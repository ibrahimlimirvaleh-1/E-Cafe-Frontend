import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { feedbackApi } from './feedbackApi'
import type { FeedbackRecord } from './types/FeedbackRecord'
import type { FeedbackScope } from './types/FeedbackScope'
import type { FeedbackPage } from './types/FeedbackPage'

export function FeedbackRecordPicker({ scope, restaurantId, value, onChange, disabled }: { scope: FeedbackScope; restaurantId: number | null; value: FeedbackRecord | null; onChange: (value: FeedbackRecord | null) => void; disabled: boolean }) {
  const { t, i18n } = useTranslation(), id = useId(), [kind, setKind] = useState<'reservation' | 'order'>(value?.kind ?? 'reservation')
  const [page, setPage] = useState<FeedbackPage<FeedbackRecord, number> | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(false), [attempt, setAttempt] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const request = useRef<AbortController | null>(null), owner = useRef(scope); owner.current = scope
  useEffect(() => {
    request.current?.abort()
    if (!expanded || disabled) return
    const controller = new AbortController(); request.current = controller; setBusy(true); setError(false); setPage(null)
    void feedbackApi.records(owner.current, kind, restaurantId, null, controller.signal).then(result => { if (!controller.signal.aborted && owner.current.current()) setPage(result) }).catch(() => { if (!controller.signal.aborted && owner.current.current()) setError(true) }).finally(() => { if (!controller.signal.aborted) setBusy(false) })
    return () => { controller.abort(); request.current?.abort() }
  }, [restaurantId, kind, attempt, i18n.resolvedLanguage, expanded, disabled])
  useEffect(() => () => request.current?.abort(), [])
  async function more() {
    if (busy || !page?.hasMore || page.cursor === null) return
    const controller = new AbortController(); request.current = controller; setBusy(true)
    try { const result = await feedbackApi.records(scope, kind, restaurantId, page.cursor, controller.signal); if (!controller.signal.aborted && scope.current()) setPage(old => old ? { ...result, items: [...old.items, ...result.items] } : result) }
    catch { if (!controller.signal.aborted) setError(true) } finally { if (!controller.signal.aborted) setBusy(false) }
  }
  const rows = page?.items ?? [], visible = value && !rows.some(item => item.kind === value.kind && item.id === value.id) ? [value, ...rows] : rows
  return <details className="feedback-records" onToggle={event => setExpanded(event.currentTarget.open)}><summary>{t('ui.feedback.optionalRecord')}</summary><p className="feedback-muted">{t('ui.feedback.recordDoesNotModify')}</p><div className="feedback-field">
    <label htmlFor={`${id}-kind`}>{t('ui.feedback.ownRecords')}</label><select id={`${id}-kind`} value={kind} disabled={disabled} onChange={event => { setKind(event.target.value as 'reservation' | 'order'); onChange(null) }}><option value="reservation">{t('ui.feedback.reservation')}</option><option value="order">{t('ui.feedback.order')}</option></select>
    <label htmlFor={id}>{t('ui.feedback.optionalRecord')}</label><select id={id} disabled={disabled || busy} value={value ? `${value.kind}:${value.id}` : ''} onChange={event => onChange(visible.find(item => `${item.kind}:${item.id}` === event.target.value) ?? null)}><option value="">{t('ui.feedback.optional')}</option>{visible.map(item => <option key={`${item.kind}:${item.id}`} value={`${item.kind}:${item.id}`}>{t(`ui.feedback.${item.kind}`)} #{item.id} · {new Date(item.createdAtUtc).toLocaleDateString(i18n.language)}</option>)}</select>
    {busy ? <p role="status">{t('ui.feedback.loading')}</p> : null}{error ? <div role="alert"><p>{t('ui.feedback.loadError')}</p><button type="button" className="feedback-link" disabled={disabled || busy} onClick={() => setAttempt(value => value + 1)}>{t('ui.feedback.retry')}</button></div> : null}
    {page && !page.items.length ? <p>{t('ui.feedback.noRecords')}</p> : null}{page?.hasMore ? <button type="button" className="feedback-link" disabled={disabled || busy} onClick={() => void more()}>{t('ui.feedback.more')}</button> : null}
  </div></details>
}
