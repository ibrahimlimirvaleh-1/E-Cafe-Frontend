import { KeyRound, RefreshCw, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { mfaApi, mfaErrorKey, type MfaStatus } from '../../shared/api/mfaApi'
import { useAuth } from '../../shared/auth/AuthContext'
import { Badge } from '../../shared/ui/Badge'
import { Button } from '../../shared/ui/Button'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { useAdminMfa } from './AdminMfaProvider'

export function AdminMfaSection() {
  const { t } = useTranslation(), { user, scopeRevision } = useAuth(), open = useAdminMfa()
  const [status, setStatus] = useState<MfaStatus | null>(null)
  const [error, setError] = useState(''), [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setStatus(null); setError('')
    if (user?.roleId === '1') void mfaApi.status(controller.signal).then(result => { if (!controller.signal.aborted) setStatus(result) }).catch(error => { if (!controller.signal.aborted) setError(mfaErrorKey(error)) })
    const reload = () => setRetry(value => value + 1)
    window.addEventListener('ecafe:mfa-status-refresh', reload)
    return () => { controller.abort(); window.removeEventListener('ecafe:mfa-status-refresh', reload) }
  }, [user?.roleId, user?.userId, scopeRevision, retry])
  if (user?.roleId !== '1') return null
  return <section className="mfa-section" aria-labelledby="mfa-section-title">
    <div className="mfa-section-heading"><ShieldCheck size={22} aria-hidden="true" /><h3 id="mfa-section-title">{t('ui.mfa.title')}</h3>{status ? <Badge tone={status.enabled ? 'success' : 'warning'}>{t(status.enabled ? 'ui.mfa.enabled' : 'ui.mfa.notEnabled')}</Badge> : null}</div>
    <p>{t('ui.mfa.description')}</p>
    {error ? <><StatusMessage tone="danger" autoHideMs={false}>{t(`ui.mfa.${error}`)}</StatusMessage><Button variant="secondary" type="button" onClick={() => setRetry(value => value + 1)}><RefreshCw size={18} />{t('ui.mfa.retry')}</Button></> : status ? <>
      {status.required && !status.enabled ? <p className="mfa-security-note">{t('ui.mfa.required')}</p> : null}
      {status.enabled ? <p>{t('ui.mfa.remaining', { count: status.recoveryCodesRemaining })}</p> : null}
      <Button variant="secondary" type="button" onClick={() => open(status.enabled ? 'regenerate' : 'enroll')}><KeyRound size={18} aria-hidden="true" />{t(status.enabled ? 'ui.mfa.regenerate' : 'ui.mfa.enable')}</Button>
    </> : <p role="status">{t('ui.mfa.loading')}</p>}
  </section>
}
