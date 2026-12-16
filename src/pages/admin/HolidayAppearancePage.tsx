import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Eye, RefreshCw, RotateCcw, Save, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../shared/auth/AuthContext'
import { RoleIds } from '../../shared/auth/authz'
import { ApiError } from '../../shared/api/httpClient'
import { Button } from '../../shared/ui/Button'
import { holidayApi } from '../../features/holidayAppearance/holidayApi'
import { holidayGroups, holidayPresets } from '../../features/holidayAppearance/holidayPresets'
import { publishHolidayRevision } from '../../features/holidayAppearance/holidayRefresh'
import type { AdminHolidayConfig } from '../../features/holidayAppearance/AdminHolidayConfig'
import type { HolidayKey } from '../../features/holidayAppearance/HolidayKey'
import '../../features/holidayAppearance/holiday-admin.css'

const Hero = lazy(() => import('../../features/holidayAppearance/HolidayHero').then(module => ({ default: module.HolidayHero })))
export default function HolidayAppearancePage() {
  const auth = useAuth()
  if (!auth.isProfileVerified || auth.user?.roleId !== RoleIds.PlatformAdmin) return null
  return <HolidaySettings key={`${auth.scopeRevision}:${auth.user.userId}:${auth.user.roleId}:${auth.user.restaurantId}`} />
}

function HolidaySettings() {
  const { t, i18n } = useTranslation(), auth = useAuth()
  const text = (key: string) => t(`ui.holiday.${key}`)
  const [saved, setSaved] = useState<AdminHolidayConfig | null>(null)
  const [draft, setDraft] = useState<{ enabled: boolean; presetKey: HolidayKey | null }>({ enabled: false, presetKey: null })
  const [busy, setBusy] = useState(false), [blocked, setBlocked] = useState(false)
  const [message, setMessage] = useState(''), [view, setView] = useState<'draft' | 'saved'>('draft')
  const active = useRef(false), request = useRef<AbortController | null>(null)
  const owner = auth.user!.userId, epoch = auth.scopeRevision.split(':')[0]
  const current = (signal: AbortSignal) => active.current && !signal.aborted && auth.isCurrentSession(owner, epoch)
  async function load(preserveDraft = false) {
    if (request.current) return
    const controller = new AbortController(); request.current = controller
    setBusy(true); setMessage('')
    try {
      const result = await holidayApi.admin(controller.signal)
      if (!current(controller.signal)) return
      setSaved(result); setBlocked(false)
      if (!preserveDraft) setDraft({ enabled: result.enabled, presetKey: result.presetKey })
      setMessage(preserveDraft ? 'reviewLatest' : '')
    } catch (error) {
      if (current(controller.signal)) { setBlocked(true); setMessage(error instanceof ApiError && [401, 403].includes(error.statusCode) ? 'denied' : 'readFailed') }
    } finally { if (current(controller.signal)) { request.current = null; setBusy(false) } }
  }
  useEffect(() => { active.current = true; void load(); return () => { active.current = false; request.current?.abort(); request.current = null } }, [])
  const dirty = saved && (draft.enabled !== saved.enabled || draft.presetKey !== saved.presetKey)
  async function save() {
    if (!saved || !dirty || blocked || request.current || !active.current || !auth.isCurrentSession(owner, epoch) || draft.enabled && !draft.presetKey) return
    const controller = new AbortController(); request.current = controller; setBusy(true); setMessage('')
    try {
      const result = await holidayApi.save(saved, draft.enabled, draft.presetKey, controller.signal)
      if (current(controller.signal)) { setSaved(result); setMessage('saved'); publishHolidayRevision(result.revision) }
    } catch (error) {
      if (current(controller.signal)) {
        setBlocked(true)
        setMessage(error instanceof ApiError && [401, 403].includes(error.statusCode) ? 'denied' : error instanceof ApiError && (error.statusCode === 409 || error.code === 'SiteHolidayChanged') ? 'conflict' : 'unknown')
      }
    } finally { if (current(controller.signal)) { request.current = null; setBusy(false) } }
  }
  const shown = view === 'draft' ? draft : saved
  const preset = draft.presetKey ? holidayPresets[draft.presetKey] : null
  return <main className="admin-page holiday-admin" aria-busy={busy}>
    <header className="holiday-admin-heading"><span><Sparkles size={16} aria-hidden="true" />{text('appearance')}</span><h1>{text('title')}</h1></header>
    {busy && !saved ? <p role="status">{text('loading')}</p> : null}
    {message ? <p className="holiday-admin-message" role="status">{text(message)}</p> : null}
    {blocked ? <Button type="button" variant="secondary" disabled={busy} onClick={() => void load(Boolean(saved))}><RefreshCw size={16} />{text('loadLatest')}</Button> : null}
    {saved ? <div className="holiday-admin-layout">
      <form className="holiday-settings-form" onSubmit={event => { event.preventDefault(); void save() }}>
        <label className="holiday-enable"><span>{text('enabled')}</span><input type="checkbox" role="switch" checked={draft.enabled} disabled={busy} onChange={event => { setDraft({ ...draft, enabled: event.target.checked }); if (!blocked) setMessage('') }} /></label>
        <label htmlFor="holiday-preset">{text('choose')}</label>
        <select id="holiday-preset" value={draft.presetKey ?? ''} disabled={busy} aria-invalid={draft.enabled && !draft.presetKey} aria-describedby={draft.enabled && !draft.presetKey ? 'holiday-preset-required' : undefined} onChange={event => { setDraft({ ...draft, presetKey: event.target.value ? event.target.value as HolidayKey : null }); if (!blocked) setMessage('') }}>
          <option value="">{text('none')}</option>
          {holidayGroups.map(group => <optgroup key={group} label={text(`group.${group}`)}>{saved.presetKeys.filter(key => holidayPresets[key].group === group).map(key => <option key={key} value={key}>{text(`name.${key}`)}</option>)}</optgroup>)}
        </select>
        {draft.enabled && !draft.presetKey ? <p id="holiday-preset-required" className="holiday-required" role="status">{text('selectRequired')}</p> : null}
        {preset && draft.presetKey ? <div className="holiday-selected-summary"><img src={`/holiday-themes/${preset.family}.jpg`} alt="" width="85" height="83" loading="lazy" /><div><strong>{text(`name.${draft.presetKey}`)}</strong><p>{text(`detail.${preset.family}`)}</p></div></div> : null}
        <p className="holiday-draft-state" role="status">{dirty ? text('unsaved') : text('matchesSaved')}</p>
        <div className="holiday-settings-actions">
          <Button type="submit" disabled={busy || blocked || !dirty || draft.enabled && !draft.presetKey}><Save size={16} />{text(busy ? 'saving' : 'save')}</Button>
          <Button type="button" variant="secondary" disabled={busy || !dirty} onClick={() => { setDraft({ enabled: saved.enabled, presetKey: saved.presetKey }); setMessage(''); setView('draft') }}><RotateCcw size={16} />{text('reset')}</Button>
        </div>
      </form>
      <section className="holiday-preview-panel" aria-labelledby="holiday-preview-title">
        <h2 id="holiday-preview-title"><Eye size={18} aria-hidden="true" />{text('preview')}</h2>
        <div className="holiday-preview-modes" role="group" aria-label={text('previewMode')}><button type="button" aria-pressed={view === 'draft'} onClick={() => setView('draft')}>{text('draftView')}</button><button type="button" aria-pressed={view === 'saved'} onClick={() => setView('saved')}>{text('savedView')}</button></div>
        {shown?.enabled && shown.presetKey ? <Suspense fallback={<p role="status">{text('loading')}</p>}><Hero holidayKey={shown.presetKey} preview /></Suspense> : <div className="holiday-off-preview"><Sparkles size={28} aria-hidden="true" /><strong>{text('standard')}</strong></div>}
        <div className="holiday-saved-summary"><span>{text('savedView')}</span><strong>{saved.enabled && saved.presetKey ? text(`name.${saved.presetKey}`) : text('off')}</strong>{!saved.enabled && saved.presetKey ? <span>{text('selectedWhileOff')}: {text(`name.${saved.presetKey}`)}</span> : null}<small>{text('revision')}{saved.revision}</small>{saved.updatedAt ? <time dateTime={saved.updatedAt}>{new Intl.DateTimeFormat(i18n.resolvedLanguage || 'az', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(saved.updatedAt))}</time> : null}</div>
      </section>
    </div> : null}
  </main>
}
