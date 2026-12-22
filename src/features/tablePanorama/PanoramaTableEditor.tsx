import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { panoramaApi } from './panoramaApi'
import { TablePanoramaEntry } from './TablePanoramaEntry'
import { PanoramaConfirmation } from './PanoramaConfirmation'
import type { PanoramaScope } from './types/PanoramaScope'
import type { PanoramaTable } from './types/PanoramaTable'
import type { PanoramaIntent } from './types/PanoramaIntent'
import type { PanoramaUploadPolicy } from './types/PanoramaUploadPolicy'

export function PanoramaTableEditor({ scope, table, restaurantName, enabled, canManage, policy, locked, start, completed }: { scope: PanoramaScope; table: PanoramaTable; restaurantName: string; enabled: boolean; canManage: boolean; policy: PanoramaUploadPolicy | null; locked: boolean; start: (intent: PanoramaIntent) => void; completed: PanoramaIntent | null }) {
  const { t } = useTranslation(), [editing, setEditing] = useState(false), [file, setFile] = useState<File | null>(null), [uploaded, setUploaded] = useState<number | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [deleting, setDeleting] = useState(false)
  const active = useRef(false), controller = useRef<AbortController | null>(null), lock = useRef(false), selection = useRef(0)
  const [fileValid, setFileValid] = useState(false)
  const tableName = table.name || t('ui.tablePanorama.tableNumber', { number: table.tableNo }), allowed = canManage && scope.audience === 'admin'
  useEffect(() => { active.current = true; return () => { active.current = false; controller.current?.abort() } }, [])
  useEffect(() => { if (completed && completed.kind !== 'setting' && completed.tableId === table.tableId) { setEditing(false); setFile(null); setUploaded(null); setFileValid(false); setError(null) } }, [completed])
  useEffect(() => { if (!allowed) { controller.current?.abort(); setEditing(false); setDeleting(false) } }, [allowed])
  const current = () => active.current && scope.current()
  async function save() {
    if (!allowed || locked || !policy || !file || !fileValid || lock.current || !current()) return
    lock.current = true; setBusy(true); setError(null); const request = new AbortController(); controller.current = request
    try {
      const imageFileId = uploaded ?? await panoramaApi.upload(scope, policy, file, request.signal)
      if (!current() || request.signal.aborted) return
      setUploaded(imageFileId)
      start({ kind: 'save', tableId: table.tableId, requestId: crypto.randomUUID(), expectedVersion: table.version, imageFileId })
    } catch { if (current() && !request.signal.aborted) setError('uploadUnknown') }
    finally { lock.current = false; if (current()) setBusy(false) }
  }
  return <article className="panorama-table-row">
    <div><h3>{tableName} <small>#{table.tableId}</small></h3><p>{t(`ui.tablePanorama.${table.hasPanorama ? enabled && table.isActive ? 'visible' : 'hiddenStored' : 'noMedia'}`)}</p></div>
    <div className="panorama-row-actions">
      {table.hasPanorama && table.imageUrl && table.width && table.height ? <TablePanoramaEntry target={{ key: `${scope.key}:${table.tableId}:${table.version}`, restaurantName, tableName, current: scope.current, load: signal => panoramaApi.image(scope, { tableId: table.tableId, version: table.version, imageUrl: table.imageUrl!, width: table.width!, height: table.height! }, signal) }} /> : null}
      {allowed ? <><button type="button" className="ui-button ui-button-secondary" disabled={locked || busy || !policy} onClick={() => setEditing(value => !value)}><ImagePlus size={17} aria-hidden="true" />{t(`ui.tablePanorama.${table.hasPanorama ? 'replace' : 'add'}`)}</button>{table.hasPanorama ? <button type="button" className="panorama-icon" disabled={locked || busy} aria-label={t('ui.tablePanorama.delete')} title={t('ui.tablePanorama.delete')} onClick={() => setDeleting(true)}><Trash2 size={17} aria-hidden="true" /></button> : null}</> : null}
    </div>
    {allowed && editing && policy ? <div className="panorama-file-editor"><label>{t('ui.tablePanorama.uploadReady')}<input type="file" accept={policy.extensions.map(ext => '.' + ext.replace(/^\./, '')).join(',')} disabled={busy || locked} onChange={async event => {
      const next = event.target.files?.[0] ?? null, epoch = ++selection.current; setFile(next); setUploaded(null); setFileValid(false); setError(null)
      if (!next) return
      if (next.size > policy.maxBytes || !next.size || !policy.mimeTypes.includes(next.type) || !policy.extensions.some(ext => next.name.toLowerCase().endsWith('.' + ext.replace(/^\./, '').toLowerCase()))) { setError('invalidFile'); return }
      try { const bitmap = await createImageBitmap(next); const valid = bitmap.width === bitmap.height * 2 && bitmap.width <= policy.maxDimension && bitmap.height <= policy.maxDimension && bitmap.width * bitmap.height <= policy.maxPixels; bitmap.close(); if (current() && selection.current === epoch) { setFileValid(valid); if (!valid) setError('invalidFile') } } catch { if (current() && selection.current === epoch) setError('invalidFile') }
    }} /></label><p>{t('ui.tablePanorama.filePolicy', { size: Number((policy.maxBytes / 1048576).toFixed(2)), dimension: policy.maxDimension })} · ≤ {Number((policy.maxPixels / 1_000_000).toFixed(2))} MP</p><p>{t('ui.tablePanorama.untilSaved')}</p>
      {file && fileValid ? <TablePanoramaEntry target={{ key: `${scope.key}:draft:${table.tableId}:${selection.current}`, restaurantName, tableName, current, load: async signal => { signal.throwIfAborted(); return file } }} /> : null}
      {error ? <p role="alert">{t(`ui.tablePanorama.${error}`)}</p> : null}
      <div className="panorama-row-actions"><button type="button" className="ui-button ui-button-primary" disabled={busy || locked || !file || !fileValid} onClick={() => void save()}>{t(`ui.tablePanorama.${busy ? 'checking' : 'save'}`)}</button><button type="button" className="ui-button ui-button-secondary" disabled={busy || locked} onClick={() => setEditing(false)}>{t('ui.tablePanorama.cancel')}</button></div>
    </div> : null}
    {allowed && deleting ? <PanoramaConfirmation title={t('ui.tablePanorama.deleteConfirm', { table: tableName })} close={() => setDeleting(false)} confirm={() => { setDeleting(false); if (!locked && current()) start({ kind: 'delete', tableId: table.tableId, expectedVersion: table.version, requestId: crypto.randomUUID() }) }}><p>{restaurantName} (#{scope.restaurantId})</p><p>{t('ui.tablePanorama.deleteScope', { table: tableName })}</p></PanoramaConfirmation> : null}
  </article>
}
