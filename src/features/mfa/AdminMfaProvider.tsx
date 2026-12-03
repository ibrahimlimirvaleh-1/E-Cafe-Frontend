import { Download, KeyRound, ShieldCheck, X } from 'lucide-react'
import qrcode from 'qrcode-generator'
import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { mfaApi, mfaErrorKey, validMfaCode, type MfaEnrollment } from '../../shared/api/mfaApi'
import { useAuth } from '../../shared/auth/AuthContext'
import { getAuthRevision, isCurrentBrowserSession } from '../../shared/auth/tokenStorage'
import { Button } from '../../shared/ui/Button'
import { TextField } from '../../shared/ui/FormField'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import type { MfaUpdateLease } from './mfaTypes'
import { remainingMfaTime } from './mfaTime'
import './mfa.css'

type Kind = 'enroll' | 'regenerate' | 'replace'
type Owner = { key: string; path: string; userId: string; epoch: string; roleId: string; restaurantId?: string; kind: Kind; authorizationExpiresAt?: string }
const MfaContext = createContext<(kind: Kind, authorizationExpiresAt?: string) => void>(() => {})
export function useAdminMfa() { return useContext(MfaContext) }

export function AdminMfaProvider({ children }: { children: ReactNode }) {
  const { user, scopeRevision } = useAuth()
  const location = useLocation()
  const [owner, setOwner] = useState<Owner | null>(null)
  const [recovery, setRecovery] = useState<{ codes: string[]; revision: number; openingPath: string; reachedLogin: boolean } | null>(null)
  const lease = useRef<MfaUpdateLease | null>(null)
  const key = `${user?.userId}:${user?.roleId}:${user?.restaurantId}:${scopeRevision}`
  useEffect(() => () => { lease.current?.dispose() }, [])
  useEffect(() => {
    if (owner && ((owner.key !== key && !lease.current?.isCurrent()) ||
      (owner.path !== location.pathname && (user || !lease.current?.isCurrent())))) setOwner(null)
    if (recovery) {
      const atLogin = location.pathname === '/login'
      // Router navigation can commit after the one-time codes render.
      const leftScreen = recovery.reachedLogin ? !atLogin : !atLogin && location.pathname !== recovery.openingPath
      if (recovery.revision !== getAuthRevision() || leftScreen) setRecovery(null)
      else if (!recovery.reachedLogin && atLogin) setRecovery({ ...recovery, reachedLogin: true })
    }
  }, [key, owner, recovery, location.pathname, user])
  const close = () => {
    lease.current?.dispose(); lease.current = null
    setOwner(null); setRecovery(null)
    window.dispatchEvent(new Event('ecafe:mfa-status-refresh'))
  }
  return <MfaContext.Provider value={(kind, authorizationExpiresAt) => {
    if (user?.roleId !== '1' || owner || recovery || document.querySelector('dialog[open], [aria-modal="true"]')) return
    if (kind === 'replace' && (!authorizationExpiresAt || !Number.isFinite(Date.parse(authorizationExpiresAt)) || Date.parse(authorizationExpiresAt) <= Date.now())) return
    setOwner({ key, path: location.pathname, userId: user.userId, roleId: user.roleId, restaurantId: user.restaurantId, epoch: scopeRevision.split(':')[0], kind, authorizationExpiresAt })
  }}>
    {children}
    {owner ? <AdminMfaDialog owner={owner} lease={lease} onClose={close} onComplete={codes => {
      setRecovery({ codes, revision: getAuthRevision(), openingPath: location.pathname, reachedLogin: location.pathname === '/login' }); setOwner(null); lease.current = null
    }} /> : null}
    {recovery ? <RecoveryCodes codes={recovery.codes} onClose={close} /> : null}
  </MfaContext.Provider>
}

function MfaModal({ children, title, onClose, pending = false, className = '' }: { children: ReactNode; title: string; onClose: () => void; pending?: boolean; className?: string }) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = dialog.current!, opener = document.activeElement, overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'; node.showModal()
    return () => {
      node.close(); document.body.style.overflow = overflow
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [])
  return createPortal(<dialog ref={dialog} className={`mfa-dialog ${className}`} aria-labelledby="mfa-dialog-title" data-sensitive="true" data-sentry-mask onCancel={event => { event.preventDefault(); if (!pending) onClose() }}>
    <header><ShieldCheck size={24} aria-hidden="true" /><button type="button" disabled={pending} title={t('ui.common.close')} aria-label={t('ui.common.close')} onClick={onClose}><X size={20} /></button></header>
    <h2 id="mfa-dialog-title">{title}</h2>{children}
  </dialog>, document.body)
}

function AdminMfaDialog({ owner, lease, onComplete, onClose }: { owner: Owner; lease: { current: MfaUpdateLease | null }; onComplete: (codes: string[]) => void; onClose: () => void }) {
  const { t } = useTranslation()
  const { isCurrentSession, beginMfaUpdate } = useAuth()
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [enrollment, setEnrollment] = useState<MfaEnrollment | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [now, setNow] = useState(Date.now())
  const active = useRef(false), request = useRef<AbortController | null>(null)
  const replacing = owner.kind === 'replace'
  const authorizationDeadline = replacing ? Date.parse(owner.authorizationExpiresAt!) : Infinity
  const [replacementDeadline, setReplacementDeadline] = useState(authorizationDeadline)
  const deadline = Math.min(replacementDeadline, enrollment ? Date.parse(enrollment.expiresAt) : Infinity)
  const authorizationExpired = replacing && (now >= replacementDeadline || error === 'recoveryAuthorizationInvalid')
  const expires = authorizationExpired || Boolean(enrollment && now >= deadline)
  useEffect(() => {
    if (replacing && expires) { setEnrollment(null); setPassword(''); setCode('') }
  }, [replacing, expires])
  useEffect(() => {
    active.current = true
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => { active.current = false; request.current?.abort(); lease.current?.dispose(); window.clearInterval(timer) }
  }, [lease])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (request.current || !active.current || !isCurrentSession(owner.userId, owner.epoch, owner.roleId, owner.restaurantId)) return
    if (!isCurrentBrowserSession()) { setError('sessionExpired'); return }
    const final = owner.kind === 'regenerate' || Boolean(enrollment)
    if ((!enrollment && !password) || (final && !validMfaCode(code)) || expires || (replacing && Date.now() >= deadline)) return
    if (final) { lease.current = beginMfaUpdate(); if (!lease.current) return }
    const controller = new AbortController(), submittedPassword = password, submittedCode = code.trim()
    let timedOut = false
    const timeout = window.setTimeout(() => { timedOut = true; controller.abort() }, 20_000)
    request.current = controller
    setPassword(''); setCode(''); setError(''); setPending(true)
    const ownsRequest = () => active.current && (final ? lease.current?.isCurrent() : isCurrentSession(owner.userId, owner.epoch, owner.roleId, owner.restaurantId))
    const current = () => ownsRequest() && !controller.signal.aborted
    try {
      if (!final) {
        const result = replacing ? await mfaApi.startReplacement(submittedPassword, controller.signal) : await mfaApi.enroll(submittedPassword, controller.signal)
        if (current()) {
          if (replacing) setReplacementDeadline(value => Math.min(value, Date.parse(result.expiresAt)))
          if (replacing && Date.now() >= Math.min(replacementDeadline, Date.parse(result.expiresAt))) setError('recoveryAuthorizationInvalid')
          else setEnrollment(result)
        }
      } else {
        const codes = owner.kind === 'regenerate'
          ? await mfaApi.regenerate({ currentPassword: submittedPassword, code: submittedCode }, controller.signal)
          : replacing ? await mfaApi.confirmReplacement(submittedCode, controller.signal) : await mfaApi.confirm(submittedCode, controller.signal)
        if (current() && lease.current?.complete()) onComplete(codes)
      }
    } catch (error) { if (current() || (timedOut && ownsRequest())) setError(isCurrentSession(owner.userId, owner.epoch, owner.roleId, owner.restaurantId) ? timedOut ? 'failed' : mfaErrorKey(error) : 'sessionExpired') }
    finally {
      window.clearTimeout(timeout)
      if (active.current && request.current === controller) {
        request.current = null; lease.current?.dispose(); lease.current = null; setPending(false)
      }
    }
  }
  const title = replacing ? 'ui.mfaReplacement.action' : owner.kind === 'enroll' ? 'ui.mfa.enable' : 'ui.mfa.regenerate'
  const description = replacing ? 'ui.mfaReplacement.description' : owner.kind === 'enroll' ? 'ui.mfa.enrollDescription' : 'ui.mfa.regenerateDescription'
  return <MfaModal title={t(title)} pending={pending} onClose={onClose} className={replacing ? 'mfa-replacement-dialog' : ''}>
    <form onSubmit={submit} autoComplete="off" aria-busy={pending}>
      <div className="mfa-dialog-body">
      <p>{t(description)}</p>
      {replacing ? <p className="mfa-countdown">{t('ui.mfaReplacement.remaining', { time: remainingMfaTime(deadline, now) })}</p> : null}
      {enrollment && !expires ? <div className="mfa-enrollment"><LocalQr uri={enrollment.authenticatorUri} />{replacing ? <details className="mfa-manual-key"><summary>{t('ui.mfa.sharedKey')}</summary><code>{enrollment.sharedKey}</code><p>{t('ui.mfa.scan')}</p></details> : <div><strong>{t('ui.mfa.sharedKey')}</strong><code>{enrollment.sharedKey}</code><p>{t('ui.mfa.scan')}</p></div>}</div> : null}
      {!enrollment ? <TextField label={t('ui.mfa.password')} type="password" autoComplete="current-password" required disabled={pending} value={password} onChange={event => setPassword(event.target.value)} /> : null}
      {enrollment || owner.kind === 'regenerate' ? <>
        <TextField label={t('ui.mfa.code')} value={code} autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required disabled={pending || Boolean(expires)} onChange={event => setCode(event.target.value)} />
      </> : null}
      {expires || error ? <StatusMessage tone="danger" autoHideMs={false} dismissible={false}>{t(replacing && (expires || error === 'recoveryAuthorizationInvalid') ? 'ui.mfaReplacement.expired' : replacing && error === 'expired' ? 'ui.mfaReplacement.setupUnavailable' : `ui.mfa.${expires ? 'enrollmentExpired' : error}`)}</StatusMessage> : null}
      <p className="mfa-security-note">{t(replacing ? 'ui.mfaReplacement.commitWarning' : 'ui.mfa.sessionWarning')}</p>
      </div>
      <footer><Button type="button" variant="secondary" disabled={pending} onClick={onClose}>{t('ui.common.cancel')}</Button><Button type="submit" disabled={pending || Boolean(expires) || (!enrollment && !password) || ((enrollment || owner.kind === 'regenerate') && !validMfaCode(code))}>{t(pending ? 'ui.mfa.verifying' : enrollment ? replacing ? 'ui.mfaReplacement.confirm' : 'ui.mfa.confirmEnable' : owner.kind === 'regenerate' ? 'ui.mfa.regenerate' : 'ui.mfa.continue')}</Button></footer>
    </form>
  </MfaModal>
}

function LocalQr({ uri }: { uri: string }) {
  const { t } = useTranslation(), ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const qr = qrcode(0, 'M'); qr.addData(new URL(uri).href); qr.make()
    const canvas = ref.current!, size = qr.getModuleCount(), cell = 4, margin = 4
    canvas.width = canvas.height = (size + margin * 2) * cell
    const context = canvas.getContext('2d')!
    context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height); context.fillStyle = '#000'
    for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) if (qr.isDark(row, column)) context.fillRect((column + margin) * cell, (row + margin) * cell, cell, cell)
    return () => context.clearRect(0, 0, canvas.width, canvas.height)
  }, [uri])
  return <canvas className="mfa-qr" ref={ref} role="img" aria-label={t('ui.mfa.qrLabel')} />
}

function RecoveryCodes({ codes, onClose }: { codes: string[]; onClose: () => void }) {
  const { t } = useTranslation()
  const [saved, setSaved] = useState(false)
  function download() {
    const url = URL.createObjectURL(new Blob([codes.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' }))
    const link = document.createElement('a'); link.href = url; link.download = 'ecafe-recovery-codes.txt'; link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <MfaModal title={t('ui.mfa.recoveryTitle')} onClose={onClose}>
    <p>{t('ui.mfa.recoveryDescription')}</p>
    <ul className="mfa-recovery-codes">{codes.map(code => <li key={code}><code>{code}</code></li>)}</ul>
    <Button type="button" variant="secondary" onClick={download}><Download size={18} aria-hidden="true" />{t('ui.mfa.download')}</Button>
    <label className="mfa-saved"><input type="checkbox" checked={saved} onChange={event => setSaved(event.target.checked)} /><span>{t('ui.mfa.saved')}</span></label>
    <Button type="button" disabled={!saved} onClick={onClose}><KeyRound size={18} aria-hidden="true" />{t('ui.mfa.backToLogin')}</Button>
  </MfaModal>
}
