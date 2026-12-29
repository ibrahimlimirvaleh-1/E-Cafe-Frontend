import { useRef, useState } from 'react'
import { Map, MapPin, Trash2, Upload } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../shared/auth/AuthContext'
import { RoleIds, hasPermission } from '../../shared/auth/authz'
import { decodeJwtPayload, getUserFromToken } from '../../shared/auth/jwt'
import { getAccessToken } from '../../shared/auth/tokenStorage'
import { useAsyncData } from '../../shared/hooks/useAsyncData'
import { FloorPlanEntry } from './FloorPlanEntry'
import { FloorPlanConfirmation } from './FloorPlanConfirmation'
import { fetchFloorPlanImage, floorPlanId } from './floorPlanApi'
import { floorPlanImageTypes, readFloorPlanContext } from './floorPlanManagementApi'
import { useFloorPlanWrite } from './useFloorPlanWrite'
import { FloorPlanMarkerEditor } from './FloorPlanMarkerEditor'
import type { FloorPlanContext } from './FloorPlanContext'
import type { FloorPlanManagementProps } from './FloorPlanManagementProps'
import type { FloorPlanOperation } from './FloorPlanOperation'
import type { FloorPlanPoint } from './FloorPlanPoint'

export function FloorPlanManagement(props: FloorPlanManagementProps) {
  const auth = useAuth()
  const token = getAccessToken()
  const user = auth.user
  const global = getUserFromToken(token)
  const sessionId = decodeJwtPayload(token)?.sessionId
  const restaurantId = Number(props.restaurantId)
  if (!auth.isAuthReady || !auth.isProfileVerified || !user || !global || !floorPlanId(restaurantId) ||
    props.restaurantId !== String(restaurantId) || typeof sessionId !== 'string' || user.userId !== global.userId) return null
  if (props.audience === 'admin'
    ? user.roleId !== RoleIds.PlatformAdmin || global.roleId !== RoleIds.PlatformAdmin || !hasPermission(user, 'EditRestaurantInfo')
    : user.roleId !== RoleIds.Manager || global.roleId === RoleIds.PlatformAdmin || user.restaurantId !== props.restaurantId || !hasPermission(user, 'ViewRestaurantInfo')) return null
  const scope = [user.userId, sessionId, props.audience, restaurantId].map(value => encodeURIComponent(value)).join(':')
  const current = () => {
    const liveToken = getAccessToken()
    return getUserFromToken(liveToken)?.userId === user.userId && decodeJwtPayload(liveToken)?.sessionId === sessionId &&
      auth.isCurrentSession(user.userId, auth.scopeRevision.split(':')[0], user.roleId, user.restaurantId)
  }
  return <ScopedFloorPlanManagement {...props} scope={scope} current={current} key={`${scope}:${auth.scopeRevision}`} />
}

function ScopedFloorPlanManagement({ restaurantId, restaurantName, audience, tables = [], scope, current }: FloorPlanManagementProps & { scope: string; current: () => boolean }) {
  const { t } = useTranslation()
  const [revision, setRevision] = useState(0)
  const [confirmation, setConfirmation] = useState<'setting' | 'delete' | 'image' | 'discard' | null>(null)
  const [checkedContext, setCheckedContext] = useState<FloorPlanContext | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [editorVersion, setEditorVersion] = useState<number | null>(null)
  const [draft, setDraft] = useState<FloorPlanPoint[]>([])
  const input = useRef<HTMLInputElement>(null)
  const id = Number(restaurantId)
  const resetEditor = () => {
    setFile(null); setEditorVersion(null); setConfirmation(null)
  }
  const refresh = () => {
    resetEditor()
    setCheckedContext(null)
    setRevision(value => value + 1)
  }
  const initial = useAsyncData<FloorPlanContext | null>(signal => readFloorPlanContext(id, audience, signal), null, [revision])
  const data = checkedContext ?? initial.data
  const isLoading = !checkedContext && initial.isLoading
  const error = !checkedContext && initial.error
  const write = useFloorPlanWrite(id, audience, scope, current, (context, settled) => {
    setCheckedContext(context)
    if (settled) resetEditor()
  }, refresh)
  const locked = write.busy || write.blocked || isLoading || Boolean(error)
  const canModify = Boolean(data?.canManage) && !locked
  const savedPlan = data?.plan
  const openEditor = savedPlan && data.version === editorVersion
  const editContext = restaurantName ?? ''

  function submit(action: 'setting' | 'image' | 'delete' | 'points') {
    if (!data || locked || (audience === 'manager' && !data.canManage) || !current()) return
    const base = { requestId: crypto.randomUUID(), expectedVersion: data.version }
    const operation: FloorPlanOperation | null = action === 'setting' ? { ...base, kind: action, enabled: !data.enabled }
      : action === 'delete' ? { ...base, kind: action }
        : action === 'points' ? { ...base, kind: action, points: draft }
          : file ? { ...base, kind: action, file } : null
    if (!operation) return
    setConfirmation(null)
    void write.run('start', operation)
  }

  function editMarkers() {
    if (!savedPlan || !data) return
    setDraft(savedPlan.points.map(point => ({ ...point, tableId: String(point.tableId) })))
    setEditorVersion(data.version)
  }

  return <section className="floor-plan-management">
    <header className="floor-plan-management-heading">
      <h2><Map size={19} aria-hidden="true" />{t('ui.floorPlan.title')}</h2>
      {data && !isLoading && !error ? <span>{t(data.enabled ? 'ui.floorPlan.enabled' : 'ui.floorPlan.disabled')}</span> : null}
    </header>
    {isLoading ? <p role="status">{t('ui.floorPlan.loading')}</p> : error || !data ? <div role="alert">
      <p>{t('ui.floorPlan.loadFailed')}</p>
      <button className="ui-button ui-button-secondary" type="button" onClick={refresh}>{t('ui.tablePanorama.retry')}</button>
    </div> : <>
      <p>{t(data.hasPlan ? 'ui.floorPlan.stored' : 'ui.floorPlan.noPlan')}</p>
      {audience === 'admin' ? <label className="floor-plan-setting">
        <input type="checkbox" role="switch" checked={data.enabled} disabled={locked} onChange={() => setConfirmation('setting')} />
        {t('ui.floorPlan.enableSetting')}
      </label> : <>
        <div className="floor-plan-editor-actions">
          {savedPlan ? <FloorPlanEntry target={{ key: savedPlan.imageUrl, context: editContext, load: signal => fetchFloorPlanImage(savedPlan, signal) }} /> : null}
          {data.canManage ? <>
            <input ref={input} type="file" hidden accept={floorPlanImageTypes} onChange={event => {
              const proposed = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (!proposed || !canModify) return
              setEditorVersion(null)
              setFile(proposed)
            }} />
            <button className="ui-button ui-button-secondary" type="button" disabled={!canModify} onClick={() => input.current?.click()}><Upload size={17} aria-hidden="true" />{t(savedPlan ? 'ui.floorPlan.replace' : 'ui.floorPlan.add')}</button>
            {savedPlan ? <>
              <button className="ui-button ui-button-secondary" type="button" disabled={!canModify} onClick={editMarkers}><MapPin size={17} aria-hidden="true" />{t('ui.floorPlan.editMarkers')}</button>
              <button className="ui-button ui-button-secondary" type="button" disabled={!canModify} onClick={() => setConfirmation('delete')}><Trash2 size={17} aria-hidden="true" />{t('ui.floorPlan.delete')}</button>
            </> : null}
          </> : null}
        </div>
        {file && data.canManage ? <div className="floor-plan-edit-block">
          <p>{file.name}</p>
          <FloorPlanEntry key={file.name + file.lastModified} target={{ key: 'new-image', context: file.name, load: async () => file }} />
          <div className="floor-plan-editor-actions">
            <button className="ui-button ui-button-secondary" type="button" disabled={locked} onClick={() => setFile(null)}>{t('ui.common.cancel')}</button>
            <button className="ui-button ui-button-primary" type="button" disabled={locked} onClick={() => setConfirmation('image')}>{t('ui.floorPlan.saveImage')}</button>
          </div>
        </div> : null}
        {openEditor && savedPlan && data.canManage ? <div className="floor-plan-edit-block">
          <FloorPlanMarkerEditor key={savedPlan.imageUrl} load={signal => fetchFloorPlanImage(savedPlan, signal)}
            points={draft} tables={tables} onChange={setDraft} disabled={locked} />
          <div className="floor-plan-editor-actions">
            <button className="ui-button ui-button-secondary" type="button" disabled={locked} onClick={() => setEditorVersion(null)}>{t('ui.common.cancel')}</button>
            <button className="ui-button ui-button-primary" type="button" disabled={locked} onClick={() => submit('points')}>{t('ui.floorPlan.saveMarkers')}</button>
          </div>
        </div> : null}
      </>}
    </>}
    {write.busy ? <p role="status">{t('ui.floorPlan.saving')}</p> : null}
    {!write.busy && write.pending && !write.status ? <p role="status">{t('ui.floorPlan.unknownResult')}</p> : null}
    {write.status ? <p role={['saved', 'discarded'].includes(write.status) ? 'status' : 'alert'}>{t(`ui.floorPlan.${write.status}`)}</p> : null}
    {!write.busy && write.pending ? <div className="floor-plan-editor-actions">
      <button className="ui-button ui-button-secondary" type="button" onClick={() => void write.run('lookup')}>{t('ui.floorPlan.checkResult')}</button>
      {write.action === 'retry' ? <button className="ui-button ui-button-secondary" type="button" onClick={() => void write.run('retry')}>{t('ui.floorPlan.retryOriginal')}</button> : null}
      {write.action === 'discard' ? <button className="ui-button ui-button-secondary" type="button" onClick={() => setConfirmation('discard')}>{t('ui.floorPlan.closeUnconfirmed')}</button> : null}
    </div> : null}
    {confirmation === 'discard' ? <FloorPlanConfirmation message={t('ui.floorPlan.confirmCloseUnconfirmed')}
      disabled={write.busy || write.action !== 'discard'}
      close={() => setConfirmation(null)}
      confirm={() => { setConfirmation(null); void write.run('discard') }} /> : confirmation && data ? <FloorPlanConfirmation
      message={t(confirmation === 'setting' ? data.enabled ? 'ui.floorPlan.confirmDisable' : 'ui.floorPlan.confirmEnable'
        : confirmation === 'delete' ? 'ui.floorPlan.confirmDelete' : savedPlan ? 'ui.floorPlan.confirmReplace' : 'ui.floorPlan.confirmAdd')}
      disabled={locked}
      close={() => setConfirmation(null)}
      confirm={() => submit(confirmation)} /> : null}
  </section>
}
