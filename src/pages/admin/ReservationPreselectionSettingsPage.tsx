import { Archive, ArrowLeft, CalendarClock, ChefHat, LockKeyhole, Package, ReceiptText, RefreshCw, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { preselectionApi } from '../../features/preselection/preselectionApi'
import type { PreselectionSetting } from '../../features/preselection/types/PreselectionSetting'
import { ApiError } from '../../shared/api/httpClient'
import { useAuth } from '../../shared/auth/AuthContext'
import { hasPermission } from '../../shared/auth/authz'
import { Badge } from '../../shared/ui/Badge'
import { Button } from '../../shared/ui/Button'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import '../../features/preselection/preselection.css'

export function ReservationPreselectionSettingsPage() {
  const { t } = useTranslation(), auth = useAuth(), { restaurantId = '' } = useParams()
  const allowed = Boolean(/^[1-9]\d*$/.test(restaurantId) && Number(restaurantId) <= 2147483647 && auth.user?.roleId === '3' && auth.user.restaurantId === restaurantId && auth.isProfileVerified && hasPermission(auth.user, 'EditRestaurantInfo'))
  const verifying = auth.user?.roleId === '3' && !auth.isProfileVerified
  return <main className="admin-page preselection-settings-page">{allowed ? <Settings key={`${auth.scopeRevision}:${auth.user?.userId}:${restaurantId}`} rid={Number(restaurantId)} /> : <StatusMessage tone={verifying ? 'info' : 'danger'} autoHideMs={false} dismissible={false}>{t(verifying ? 'ui.preselection.loading' : 'ui.preselection.denied')}</StatusMessage>}</main>
}
function Settings({ rid }: { rid: number }) {
  const { t } = useTranslation(), auth = useAuth(), tr = (key: string) => t('ui.preselection.' + key)
  const [data, setData] = useState<PreselectionSetting | null>(null), [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [confirm, setConfirm] = useState(false)
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [needsReload, setNeedsReload] = useState(false), [denied, setDenied] = useState(false)
  const request = useRef<AbortController | null>(null), pending = useRef<symbol | null>(null), mounted = useRef(false)
  const toggle = useRef<HTMLInputElement>(null), confirmHeading = useRef<HTMLHeadingElement>(null)
  const current = (signal: AbortSignal) => !signal.aborted && mounted.current && auth.isCurrentSession(auth.user!.userId, auth.scopeRevision.split(':')[0], '3', String(rid))
  const restaurantName = auth.user?.profiles.find(p => p.restaurantId === String(rid) && p.roleId === '3')?.restaurantName || '#' + rid
  useEffect(() => {
    mounted.current = true
    const controller = new AbortController(); request.current = controller
    setLoading(true); setData(null); setError(''); setNotice(''); setConfirm(false)
    void preselectionApi.manager(rid, controller.signal).then(value => {
      if (!current(controller.signal)) return
      setData(value); setNeedsReload(false); setDenied(false)
    }).catch(caught => {
      if (!current(controller.signal)) return
      const forbidden = caught instanceof ApiError && [401, 403].includes(caught.statusCode)
      setDenied(forbidden); setNeedsReload(true); setError(forbidden ? 'denied' : 'loadFailed')
    }).finally(() => { if (current(controller.signal)) setLoading(false) })
    return () => { mounted.current = false; request.current?.abort(); pending.current = null }
  }, [revision])
  useEffect(() => { if (confirm) confirmHeading.current?.focus() }, [confirm])
  async function update(enabled: boolean) {
    if (!data || pending.current || loading || needsReload || denied || enabled && (!data.ready || !data.canEnable)) return
    const controller = new AbortController(), token = Symbol(); request.current?.abort(); request.current = controller
    if (!current(controller.signal)) return
    pending.current = token; setBusy(true); setError(''); setNotice('')
    try {
      const value = await preselectionApi.update(rid, enabled, data.version, controller.signal)
      if (!current(controller.signal)) return
      setData(value); setConfirm(false); setNotice(enabled ? 'enabledSaved' : 'disabledSaved')
    } catch (caught) {
      if (!current(controller.signal)) return
      const forbidden = caught instanceof ApiError && [401, 403].includes(caught.statusCode)
      const code = caught instanceof ApiError ? String(caught.code) : ''
      setDenied(forbidden); setNeedsReload(true); setConfirm(false)
      setError(forbidden ? 'denied' : ['PreselectionSettingChanged', '5140'].includes(code) ? 'changed' : ['PreselectionFlowNotReady', '5138'].includes(code) ? 'notReady' : 'saveUncertain')
    } finally { if (pending.current === token) { pending.current = null; if (current(controller.signal)) setBusy(false) } }
  }
  function cancel() { if (!pending.current) { setConfirm(false); toggle.current?.focus() } }
  return <>
    <Link className="preselection-back" to={`/admin/restaurants/${rid}`}><ArrowLeft size={16} />{tr('back')}</Link>
    <header className="preselection-heading"><div><h1>{tr('title')}</h1><p>{restaurantName}</p></div><Badge><ShieldCheck size={14} />{tr('ownRestaurant')}</Badge></header>
    {error ? <StatusMessage tone="danger" autoHideMs={false} dismissible={false}>{tr(error)}</StatusMessage> : null}
    {notice ? <StatusMessage tone="success" autoHideMs={false} dismissible={false}>{tr(notice)}</StatusMessage> : null}
    {loading ? <StatusMessage tone="info" autoHideMs={false} dismissible={false}>{tr('loading')}</StatusMessage> : null}
    {!busy && !denied ? <Button type="button" className="preselection-refresh" variant="secondary" disabled={loading} onClick={() => setRevision(v => v + 1)}><RefreshCw size={16} />{tr('refresh')}</Button> : null}
    {data && !denied ? <div className="preselection-settings-layout" aria-busy={busy}>
      <div><section className="preselection-setting-band">
        <header><h2>{tr('settingTitle')}</h2><Badge tone={data.enabled && data.ready ? 'success' : 'neutral'}>{tr(data.enabled ? 'on' : 'off')}</Badge></header>
        <div className="preselection-switch-row"><div><h3>{tr('switchLabel')}</h3><p>{tr('switchHint')}</p></div>
          <label className="preselection-switch"><input ref={toggle} type="checkbox" role="switch" aria-label={tr('switchLabel')} aria-describedby="preselection-availability" checked={data.enabled} disabled={loading || busy || needsReload || !data.enabled && !data.canEnable} onChange={e => { if (e.target.checked) void update(true); else setConfirm(true) }} /><span>{tr(busy ? 'saving' : data.enabled ? 'on' : 'off')}</span></label>
        </div>
        <div id="preselection-availability"><StatusMessage tone={!data.ready || !data.canEnable ? 'warning' : 'info'} autoHideMs={false} dismissible={false}>{tr(!data.ready ? 'notReady' : data.canCreateSelection ? 'available' : 'unavailable')}</StatusMessage></div>
        {data.blockers.length ? <ul className="preselection-blockers">{data.blockers.map(code => <li key={code}><LockKeyhole size={15} />{tr(['selectionStorage', 'selectionRevisionAndHistory', 'arrivalConsentAndOrderConversion'].includes(code) ? 'blocker.' + code : 'blocker.unknown')}</li>)}</ul> : null}
        <dl className="preselection-facts"><div><dt>{tr('scope')}</dt><dd>{restaurantName}</dd></div><div><dt>{tr('initialState')}</dt><dd>{tr('off')}</dd></div></dl>
        {confirm ? <section className="preselection-close-confirm" aria-labelledby="preselection-close-title" onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); cancel() } }}>
          <h3 id="preselection-close-title" ref={confirmHeading} tabIndex={-1}>{tr('closeTitle')}</h3><p>{tr('closeHint')}</p><p>{tr(data.existingSelectionSupported ? 'reductionOnly' : 'existingUnavailable')}</p>
          <div><Button type="button" variant="secondary" disabled={busy} onClick={cancel}>{tr('cancel')}</Button><Button type="button" disabled={busy || needsReload} onClick={() => void update(false)}>{tr(busy ? 'saving' : 'closeAction')}</Button></div>
        </section> : null}
      </section><section className="preselection-preservation"><h2><Archive size={18} />{tr('preservedTitle')}</h2><p>{tr('preservedHint')}</p>{!data.existingSelectionSupported ? <p>{tr('existingUnavailable')}</p> : null}</section></div>
      <aside className="preselection-rules"><h2>{tr('rulesTitle')}</h2>{([[CalendarClock, 'reservationOnly'], [ChefHat, 'arrivalRule'], [Package, 'stockRule'], [ReceiptText, 'paymentRule']] as const).map(([Icon, key]) => <div key={key}><Icon size={18} /><div><h3>{tr(key + 'Title')}</h3><p>{tr(key + 'Hint')}</p></div></div>)}</aside>
    </div> : null}
  </>
}
