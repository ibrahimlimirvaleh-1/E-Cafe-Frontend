import { useEffect, useRef, useState } from 'react'
import { Mail, RefreshCw, Save } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../shared/auth/AuthContext'
import { ApiError } from '../../shared/api/httpClient'
import { Button } from '../../shared/ui/Button'
import { campaignEmailApi } from './campaignEmailApi'
import type { CampaignEmailPreference } from './CampaignEmailPreference'
import './campaign-discovery.css'

export function CampaignEmailPreferenceEditor() {
  const { t } = useTranslation(), auth = useAuth()
  const text = (key: string) => t(`ui.campaignDiscovery.${key}`)
  const [baseline, setBaseline] = useState<CampaignEmailPreference | null>(null)
  const [draft, setDraft] = useState(false)
  const [busy, setBusy] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [message, setMessage] = useState('')
  const request = useRef<AbortController | null>(null)
  const active = useRef(false)
  const owner = auth.user!.userId, epoch = auth.scopeRevision.split(':')[0]
  const ownsSession = () => active.current && auth.isCurrentSession(owner, epoch)
  const current = (signal: AbortSignal) => ownsSession() && !signal.aborted
  async function load(preserveDraft = false) {
    if (request.current) return
    const controller = new AbortController(); request.current = controller
    setBusy(true); setMessage('')
    try {
      const result = await campaignEmailApi.get(controller.signal)
      if (!current(controller.signal)) return
      setBaseline(result); if (!preserveDraft) setDraft(result.emailEnabled)
      setBlocked(false); setMessage(preserveDraft ? 'reviewPreference' : '')
    } catch (error) {
      if (current(controller.signal)) { setBlocked(true); setMessage(error instanceof ApiError && [401, 403].includes(error.statusCode) ? 'preferenceDenied' : 'preferenceFailed') }
    } finally { if (current(controller.signal)) { request.current = null; setBusy(false) } }
  }
  useEffect(() => {
    active.current = true; void load()
    return () => { active.current = false; request.current?.abort(); request.current = null }
  }, [])
  async function save() {
    if (request.current || !baseline || blocked || !ownsSession()) return
    const controller = new AbortController(); request.current = controller
    setBusy(true); setMessage('')
    try {
      const result = await campaignEmailApi.save(baseline, draft, controller.signal)
      if (current(controller.signal)) { setBaseline(result); setMessage('preferenceSaved') }
    } catch (error) {
      if (current(controller.signal)) { setBlocked(true); setMessage(error instanceof ApiError && [401, 403].includes(error.statusCode) ? 'preferenceDenied' : 'preferenceUnknown') }
    } finally { if (current(controller.signal)) { request.current = null; setBusy(false) } }
  }
  return <section className="campaign-email-preferences" aria-labelledby="campaign-email-heading" aria-busy={busy}>
    <h2 id="campaign-email-heading"><Mail size={20} aria-hidden="true" />{text('preferenceTitle')}</h2>
    <p>{text('preferenceDescription')}</p>
    {baseline ? <label className="campaign-email-toggle"><input type="checkbox" checked={draft} disabled={busy || blocked} onChange={event => { setDraft(event.target.checked); setMessage('') }} /><span>{text('emailEnabled')}</span></label> : busy ? <p role="status">{t('ui.restaurantCampaigns.loading')}</p> : null}
    <p className="muted-text">{text('emailOnly')}</p>
    {message ? <p role="status" className="campaign-email-feedback">{text(message)}</p> : null}
    <div className="campaign-email-actions">
      {baseline ? <Button type="button" disabled={busy || blocked || draft === baseline.emailEnabled} onClick={() => void save()}><Save size={16} />{t('ui.restaurantCampaigns.saveChanges')}</Button> : null}
      {blocked ? <Button type="button" variant="secondary" disabled={busy} onClick={() => void load(Boolean(baseline))}><RefreshCw size={16} />{text('checkPreference')}</Button> : null}
    </div>
  </section>
}
