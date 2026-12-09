import { Check, History, Pencil, RefreshCw, Save, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../shared/auth/AuthContext'
import { hasPermission } from '../../shared/auth/authz'
import { decodeJwtPayload } from '../../shared/auth/jwt'
import { getAccessToken } from '../../shared/auth/tokenStorage'
import { formatReservationDateTime } from '../../shared/lib/dateFormatting'
import { Badge } from '../../shared/ui/Badge'
import { Button } from '../../shared/ui/Button'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { selectionDraftChanged } from './selectionDraft'
import { SelectionHistory } from './SelectionHistory'
import { SelectionRows } from './SelectionRows'
import { SelectionSummary } from './SelectionSummary'
import { useSelectionController } from './useSelectionController'
import type { SelectionScope } from './types/SelectionScope'
import type { ReservationSelectionPanelProps } from './types/ReservationSelectionPanelProps'
import './reservation-selection.css'

export function ReservationSelectionPanel(props: ReservationSelectionPanelProps) {
  const auth = useAuth(), claims = decodeJwtPayload(getAccessToken())
  const allowed = auth.isAuthReady && auth.isProfileVerified && (props.viewer === 'customer' ? auth.user?.roleId === '5' : ['2', '3'].includes(auth.user?.roleId || '') && auth.user?.restaurantId === String(props.restaurantId) && hasPermission(auth.user, 'ManageReservations'))
  if (!allowed || !auth.user || typeof claims?.sessionId !== 'string' || !claims.sessionId) return null
  const scope = { userId: auth.user.userId, sessionId: claims.sessionId, restaurantId: props.restaurantId, reservationId: props.reservationId }
  return <SelectionPanel key={`${auth.scopeRevision}:${props.viewer}:${JSON.stringify(scope)}`} {...props} scope={scope} />
}
function SelectionPanel({ scope, viewer, depositAmount }: ReservationSelectionPanelProps & { scope: SelectionScope }) {
  const { t } = useTranslation(), tr = (key: string) => t('ui.reservationSelection.' + key)
  const state = useSelectionController(scope, viewer), [tab, setTab] = useState<'selection' | 'history'>('selection')
  const root = useRef<HTMLElement>(null), editButton = useRef<HTMLButtonElement>(null)
  const wasEditing = useRef(false)
  useEffect(() => { if (state.editing) root.current?.querySelector<HTMLElement>('.selection-quantity button:not(:disabled), textarea:not(:disabled), .selection-line-actions button')?.focus(); else if (wasEditing.current) editButton.current?.focus(); wasEditing.current = state.editing }, [state.editing])
  const closeEdit = () => state.cancel()
  const s = state.saved
  if (state.phase === 'loading') return <p role="status">{tr('loading')}</p>
  if (state.phase === 'denied' || !s && state.error) return <StatusMessage tone="danger" autoHideMs={false} dismissible={false}><p>{tr(state.phase === 'denied' ? 'denied' : 'loadFailed')}</p><Button type="button" variant="secondary" onClick={state.refresh} disabled={state.busy}>{tr('refresh')}</Button></StatusMessage>
  if (!s || s.revision === 0) return null
  return <section ref={root} className="reservation-selection selection-saved-section" aria-label={tr('title')} onKeyDown={e => { if (e.key === 'Escape' && state.editing && !state.busy && state.phase === 'idle') { e.preventDefault(); closeEdit() } }}>
    <header className="selection-heading"><div><h2>{tr('title')}</h2><p>{t('ui.reservationSelection.version', { count: s.revision })}</p></div><Badge tone={state.editing ? 'warning' : 'neutral'}>{tr(state.editing ? 'draft' : 'saved')}</Badge></header>
    {viewer === 'restaurant' || s.mode === 'readOnly' ? <StatusMessage tone="info" autoHideMs={false} dismissible={false}>{tr(viewer === 'restaurant' ? 'restaurantHint' : 'readonlyHint')}</StatusMessage> : s.mode === 'reduceOnly' ? <StatusMessage tone="warning" autoHideMs={false} dismissible={false}>{tr('reduceHint')}</StatusMessage> : null}
    <div className="selection-tabs" role="group" aria-label={tr('title')}><button type="button" aria-pressed={tab === 'selection'} disabled={state.busy} onClick={() => setTab('selection')}>{tr('selection')}</button><button type="button" aria-pressed={tab === 'history'} disabled={state.busy} onClick={() => setTab('history')}><History size={15} /> {tr('history')}</button></div>
    {tab === 'history' ? <SelectionHistory scope={scope} viewer={viewer} revision={s.revision} /> : <>
      {state.phase === 'conflict' ? <><StatusMessage tone="warning" autoHideMs={false} dismissible={false}><strong>{tr(state.reviewTitle)}</strong><p>{state.error || tr('conflictHint')}</p></StatusMessage><div className="selection-comparison"><section><h3>{tr('latest')}</h3>{state.latest ? <SelectionRows lines={state.latest.items} /> : null}</section><section><h3>{tr('myDraft')}</h3><SelectionRows lines={s.items} draft={state.draft} /></section></div><Button type="button" disabled={state.busy || !state.latest} onClick={state.restart}>{tr('restart')}</Button></> : <div className="selection-layout"><div><div className="selection-section-heading"><h3>{tr(state.editing ? 'draft' : 'selection')}</h3>{!state.editing && state.canEdit ? <button ref={editButton} type="button" className="ui-button ui-button-secondary" onClick={state.edit}><Pencil size={16} />{tr('edit')}</button> : null}</div>
        <SelectionRows lines={s.items} draft={state.editing ? state.draft : undefined} editing={state.editing} busy={state.busy || state.phase !== 'idle'} reduceOnly={s.mode === 'reduceOnly'} maxNoteLength={s.maxNoteLength} onChange={state.change} />
        <div className="selection-version"><span>{tr('currentVersion')} · v{s.revision}</span>{s.updatedAt ? <time dateTime={s.updatedAt}>{formatReservationDateTime(s.updatedAt)}</time> : null}</div>
        {state.editing ? <><p className="selection-hint">{tr('noteHint')}</p><div className="selection-actions"><Button type="button" variant="secondary" disabled={state.busy || state.phase !== 'idle'} onClick={closeEdit}><X size={16} />{tr('cancel')}</Button><Button type="button" variant="secondary" disabled={state.busy || state.phase !== 'idle' || !state.draft.length} onClick={() => state.change([])}>{tr('clear')}</Button><Button type="button" disabled={!state.canEdit || !selectionDraftChanged(s, state.draft)} onClick={state.save}><Save size={16} />{tr('save')}</Button></div></> : null}
      </div><SelectionSummary selection={s} draft={state.editing ? state.draft : undefined} depositAmount={depositAmount} /></div>}
      {state.busy ? <p role="status">{tr(state.phase === 'unknown' ? 'saving' : 'loading')}</p> : null}
      {state.phase === 'unknown' && !state.busy ? <StatusMessage tone="warning" autoHideMs={false} dismissible={false}>{tr('unknown')}<div className="selection-actions"><Button type="button" variant="secondary" onClick={state.refresh}><RefreshCw size={16} />{tr('check')}</Button>{state.retry ? <Button type="button" onClick={state.retrySame}>{tr('retry')}</Button> : null}</div></StatusMessage> : null}
      {state.error && state.phase !== 'unknown' && state.phase !== 'conflict' ? <StatusMessage tone="danger" autoHideMs={false} dismissible={false}><p>{state.error}</p><Button type="button" variant="secondary" onClick={state.refresh} disabled={state.busy}>{tr('refresh')}</Button></StatusMessage> : null}
      {state.notice ? <p role="status" className="selection-hint"><Check size={16} />{state.notice}</p> : null}
      {state.archived ? <section><h3>{tr('archivedDraft')}</h3><SelectionRows lines={state.archived} /></section> : null}
    </>}
  </section>
}
