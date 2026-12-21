import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { feedbackApi } from './feedbackApi'
import type { FeedbackScope } from './types/FeedbackScope'
import type { FeedbackRestaurant } from './types/FeedbackRestaurant'
import type { FeedbackPage } from './types/FeedbackPage'

export function FeedbackRestaurantPicker({ scope, value, onChange, disabled }: { scope: FeedbackScope; value: FeedbackRestaurant | null; onChange: (value: FeedbackRestaurant | null) => void; disabled: boolean }) {
  const { t, i18n } = useTranslation(), id = useId(), [attempt, setAttempt] = useState(0)
  const [page, setPage] = useState<FeedbackPage<FeedbackRestaurant, number> | null>(null), [error, setError] = useState(false), [busy, setBusy] = useState(true)
  const request = useRef<AbortController | null>(null), owner = useRef(scope); owner.current = scope
  useEffect(() => {
    request.current?.abort()
    const controller = new AbortController(); request.current = controller
    setBusy(true); setPage(null); setError(false)
    void feedbackApi.restaurants(owner.current, '', null, controller.signal).then(result => { if (!controller.signal.aborted && owner.current.current()) setPage(result) }).catch(() => { if (!controller.signal.aborted && owner.current.current()) setError(true) }).finally(() => { if (!controller.signal.aborted) setBusy(false) })
    return () => { controller.abort(); request.current?.abort() }
  }, [attempt, i18n.resolvedLanguage])
  async function more() {
    if (busy || !page?.hasMore || page.cursor === null) return
    const controller = new AbortController(); request.current = controller; setBusy(true)
    try { const result = await feedbackApi.restaurants(scope, '', page.cursor, controller.signal); if (!controller.signal.aborted && scope.current()) setPage(old => old ? { ...result, items: [...old.items, ...result.items.filter(item => !old.items.some(existing => existing.id === item.id))] } : result) }
    catch { if (!controller.signal.aborted && scope.current()) setError(true) }
    finally { if (!controller.signal.aborted) setBusy(false) }
  }
  useEffect(() => () => request.current?.abort(), [])
  const options = page?.items ?? [], visible = value && !options.some(item => item.id === value.id) ? [value, ...options] : options
  return <div className="feedback-field">
    <label htmlFor={id}>{t('ui.feedback.selectRestaurant')}</label>
    <select id={id} value={value?.id ?? ''} disabled={disabled} required onChange={event => onChange(visible.find(item => item.id === Number(event.target.value)) ?? null)}><option value="">{t('ui.feedback.selectRestaurant')}</option>{visible.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
    {busy ? <p role="status">{t('ui.feedback.loading')}</p> : null}
    {error ? <div role="alert"><p>{t('ui.feedback.loadError')}</p><button type="button" className="feedback-link" disabled={busy || disabled} onClick={() => setAttempt(value => value + 1)}>{t('ui.feedback.retry')}</button></div> : null}
    {page?.hasMore ? <button type="button" className="feedback-link" disabled={busy || disabled} onClick={() => void more()}>{t('ui.feedback.more')}</button> : null}
  </div>
}
