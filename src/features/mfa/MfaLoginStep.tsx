import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { mfaApi, mfaErrorKey, validMfaCode, type MfaChallenge } from '../../shared/api/mfaApi'
import { getAuthRevision, type AuthTokens } from '../../shared/auth/tokenStorage'
import { Brand } from '../../shared/layout/Brand'
import { Button } from '../../shared/ui/Button'
import { TextField } from '../../shared/ui/FormField'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import './mfa.css'

export function MfaLoginStep({ challenge, onComplete, onCancel }: { challenge: MfaChallenge; onComplete: (tokens: AuthTokens, recoveryLogin: boolean) => void; onCancel: () => void }) {
  const { t } = useTranslation()
  const [code, setCode] = useState('')
  const [recovery, setRecovery] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [now, setNow] = useState(Date.now())
  const active = useRef(false)
  const request = useRef<AbortController | null>(null)
  const revision = useRef(getAuthRevision())
  const expired = now >= Date.parse(challenge.expiresAt) || error === 'expired'
  useEffect(() => {
    active.current = true
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => { active.current = false; request.current?.abort(); window.clearInterval(timer) }
  }, [])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (request.current || !active.current || revision.current !== getAuthRevision() || Date.now() >= Date.parse(challenge.expiresAt) || !validMfaCode(code, recovery)) return
    const controller = new AbortController()
    let timedOut = false
    const timeout = window.setTimeout(() => { timedOut = true; controller.abort() }, 20_000)
    request.current = controller
    const submitted = code.trim()
    setCode(''); setPending(true); setError('')
    const current = () => active.current && !controller.signal.aborted && revision.current === getAuthRevision()
    try {
      const tokens = await mfaApi.verify({ challengeToken: challenge.challengeToken, code: submitted }, controller.signal)
      if (current()) onComplete(tokens, recovery)
    } catch (error) { if (current() || (timedOut && active.current && revision.current === getAuthRevision())) setError(timedOut ? 'failed' : mfaErrorKey(error)) }
    finally { window.clearTimeout(timeout); if (active.current && request.current === controller) { request.current = null; setPending(false) } }
  }
  return <form className="auth-card mfa-login" onSubmit={submit} autoComplete="off" data-sensitive="true" data-sentry-mask>
    <Brand />
    <div className="mfa-heading"><ShieldCheck size={26} aria-hidden="true" /><h1>{t('ui.mfa.verifyTitle')}</h1><p>{t('ui.mfa.verifyDescription')}</p></div>
    <div className="mfa-modes" role="group" aria-label={t('ui.mfa.codeMethod')}>
      <button type="button" disabled={pending} aria-pressed={!recovery} onClick={() => { setRecovery(false); setCode(''); setError('') }}>{t('ui.mfa.authenticator')}</button>
      <button type="button" disabled={pending} aria-pressed={recovery} onClick={() => { setRecovery(true); setCode(''); setError('') }}>{t('ui.mfa.recoveryCode')}</button>
    </div>
    <TextField label={t(recovery ? 'ui.mfa.recoveryCode' : 'ui.mfa.code')} value={code} autoFocus required disabled={pending || expired} autoComplete={recovery ? 'off' : 'one-time-code'} inputMode={recovery ? 'text' : 'numeric'} pattern={recovery ? '[A-Fa-f0-9]{32}' : '[0-9]{6}'} maxLength={recovery ? 32 : 6} onChange={event => setCode(event.target.value)} />
    {expired || error ? <StatusMessage tone="danger" autoHideMs={false} dismissible={false}>{t(`ui.mfa.${expired ? 'expired' : error}`)}</StatusMessage> : null}
    <Button type="submit" disabled={pending || expired || !validMfaCode(code, recovery)}>{t(pending ? 'ui.mfa.verifying' : 'ui.mfa.verify')}</Button>
    <Button type="button" variant="ghost" onClick={onCancel}><ArrowLeft size={18} aria-hidden="true" />{t('ui.mfa.backToLogin')}</Button>
  </form>
}
