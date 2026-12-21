import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { panoramaApi } from './panoramaApi'
import { usePanoramaScope } from './usePanoramaScope'
import { usePanoramaOperation } from './usePanoramaOperation'
import { PanoramaTableEditor } from './PanoramaTableEditor'
import { PanoramaConfirmation } from './PanoramaConfirmation'
import type { PanoramaScope } from './types/PanoramaScope'
import type { PanoramaContext } from './types/PanoramaContext'
import './table-panorama-management.css'

export function TablePanoramaManagement({ restaurantId }: { restaurantId: string }) {
  const { i18n } = useTranslation(), scope = usePanoramaScope(/^[1-9]\d*$/.test(restaurantId) ? Number(restaurantId) : 0, true)
  return scope ? <PanoramaManagementContent key={`${scope.viewKey}:${i18n.resolvedLanguage}`} scope={scope} /> : null
}
function PanoramaManagementContent({ scope }: { scope: PanoramaScope }) {
  const { t } = useTranslation(), [context, setContext] = useState<PanoramaContext | null>(null), [error, setError] = useState(false), [loading, setLoading] = useState(true), [attempt, setAttempt] = useState(0), [disable, setDisable] = useState(false), active = useRef(false)
  async function refresh(signal: AbortSignal) {
    try { const next = await panoramaApi.context(scope, signal); if (!active.current || !scope.current() || signal.aborted) throw new DOMException('Aborted', 'AbortError'); setContext(next); setError(false); return next }
    catch (error) { if (active.current && scope.current() && !signal.aborted) { setContext(null); setError(true) }; throw error }
  }
  const operation = usePanoramaOperation(scope, refresh, () => { setContext(null); setError(true) })
  useEffect(() => { active.current = true; const controller = new AbortController(); setLoading(true); void refresh(controller.signal).catch(() => {}).finally(() => { if (active.current && scope.current()) setLoading(false) }); return () => { active.current = false; controller.abort() } }, [attempt])
  const canManage = scope.audience === 'admin' && context?.canManage === true, blocked = operation.locked || loading || error
  return <section className="panorama-management" aria-labelledby="panorama-management-title" aria-busy={loading || operation.phase === 'busy'}>
    <header><div><h2 id="panorama-management-title">{t('ui.tablePanorama.feature')}</h2>{context ? <p>{context.restaurantName} (#{context.restaurantId})</p> : null}</div>{scope.audience === 'manager' ? <span>{t('ui.tablePanorama.managerReadonly')}</span> : null}</header>
    {loading ? <p role="status">{t('ui.tablePanorama.loadingContext')}</p> : null}
    {operation.phase === 'busy' ? <p role="status">{t('ui.tablePanorama.saving')}</p> : null}
    {error ? <div role="alert"><p>{t('ui.tablePanorama.contextFailed')}</p><button type="button" className="ui-button ui-button-secondary" disabled={loading || operation.phase === 'busy'} onClick={() => setAttempt(v => v + 1)}>{t('ui.tablePanorama.retry')}</button></div> : null}
    {operation.message ? <div className="panorama-operation" role="status"><p>{t(`ui.tablePanorama.${operation.message}`)}</p>{operation.intent ? <p>{t('ui.tablePanorama.pendingTarget', { restaurant: scope.restaurantId, table: operation.intent.kind === 'setting' ? t('ui.tablePanorama.setting') : operation.intent.tableId })}</p> : null}
      {operation.phase === 'unknown' ? <button className="ui-button ui-button-secondary" type="button" onClick={operation.check}>{t('ui.tablePanorama.checkResult')}</button> : null}
      {operation.phase === 'missing' ? <><button className="ui-button ui-button-secondary" type="button" onClick={operation.retrySame}>{t('ui.tablePanorama.retrySame')}</button><button className="ui-button ui-button-secondary" type="button" onClick={operation.discard}>{t('ui.tablePanorama.reviewDraft')}</button></> : null}
    </div> : null}
    {context ? <>
      <div className="panorama-setting"><div><h3>{t('ui.tablePanorama.setting')}</h3><p>{t(`ui.tablePanorama.${context.enabled ? 'enabledHelp' : 'disabledHelp'}`)}</p></div>{canManage ? <label className="panorama-switch"><input type="checkbox" role="switch" checked={context.enabled} disabled={blocked} aria-label={t('ui.tablePanorama.setting')} onChange={event => { if (!event.target.checked) setDisable(true); else operation.start({ kind: 'setting', requestId: crypto.randomUUID(), expectedVersion: context.settingVersion, enabled: true }) }} /><span>{t(`ui.tablePanorama.${context.enabled ? 'enabled' : 'disabled'}`)}</span></label> : <strong>{t(`ui.tablePanorama.${context.enabled ? 'enabled' : 'disabled'}`)}</strong>}</div>
      {scope.audience === 'manager' ? <p>{t('ui.tablePanorama.managerHelp')}</p> : null}
      <div className="panorama-table-list">{context.tables.map(table => <PanoramaTableEditor key={table.tableId} scope={scope} table={table} restaurantName={context.restaurantName} enabled={context.enabled} canManage={canManage} policy={context.uploadPolicy} locked={blocked} start={operation.start} completed={operation.completed} />)}</div>
      {!context.tables.length ? <p>{t('ui.tablePanorama.noTables')}</p> : null}
      {canManage && !context.uploadPolicy ? <p role="status">{t('ui.tablePanorama.policyUnavailable')}</p> : null}
    </> : null}
    {disable && context && canManage ? <PanoramaConfirmation title={t('ui.tablePanorama.disableConfirm')} close={() => setDisable(false)} confirm={() => { setDisable(false); if (!blocked) operation.start({ kind: 'setting', requestId: crypto.randomUUID(), expectedVersion: context.settingVersion, enabled: false }) }}><p>{context.restaurantName} (#{context.restaurantId})</p><p>{t('ui.tablePanorama.disableHelp')}</p><p>{t('ui.tablePanorama.unaffected')}</p></PanoramaConfirmation> : null}
  </section>
}
