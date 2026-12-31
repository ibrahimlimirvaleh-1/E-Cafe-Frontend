import { useEffect, useRef, useState } from 'react'
import { ApiError } from '../../shared/api/httpClient'
import { useAuth } from '../../shared/auth/AuthContext'
import { i18n } from '../../shared/i18n/i18n'
import { selectionApi } from './selectionApi'
import { validateSelectionAppliedRevision } from './selectionContracts'
import { draftFromSelection, selectionDraftChanged, validSelectionDraft } from './selectionDraft'
import { archiveRejectedSelectionIntent, clearSelectionIntent, hasSelectionPackageRejection, readSelectionDraftArchive, readSelectionIntent, readSelectionPointer, rememberSelectionPackageRejection, selectionPackageRejectionKey, selectionPointerKey, storeSelectionIntent, withSelectionLock } from './selectionIntent'
import { selectionErrorCode, selectionRejectionKey } from './selectionMessages'
import { SelectionRecoveryError } from './SelectionRecoveryError'
import type { SelectionScope } from './types/SelectionScope'
import type { SelectionSnapshot } from './types/SelectionSnapshot'
import type { SelectionDraftLine } from './types/SelectionDraftLine'
import type { SelectionWrite } from './types/SelectionWrite'
import type { SelectionReceipt } from './types/SelectionReceipt'
import type { SelectionLine } from './types/SelectionLine'

const text = (key: string) => i18n.t('ui.reservationSelection.' + key)
const denied = (e: unknown) => e instanceof ApiError && [401, 403].includes(e.statusCode)
const missing = (e: unknown) => e instanceof ApiError && e.statusCode === 404
const packageUnavailable = 'PackageModuleUnavailable'

export function useSelectionController(scope: SelectionScope, viewer: 'customer' | 'restaurant') {
  const auth = useAuth(), epoch = auth.scopeRevision.split(':')[0]
  const [saved, setSaved] = useState<SelectionSnapshot | null>(null)
  const [draft, setDraft] = useState<SelectionDraftLine[]>([])
  const [archived, setArchived] = useState<SelectionLine[] | null>(null)
  const [archivedNew, setArchivedNew] = useState<SelectionDraftLine[]>([])
  const [archivedSubmission, setArchivedSubmission] = useState<SelectionDraftLine[] | null>(null)
  const [latest, setLatest] = useState<SelectionSnapshot | null>(null)
  const [editing, setEditing] = useState(false)
  const [phase, setPhase] = useState<'loading' | 'idle' | 'unknown' | 'conflict' | 'denied'>('loading')
  const [error, setError] = useState(''), [notice, setNotice] = useState('')
  const [reviewTitle, setReviewTitle] = useState('conflict')
  const [busy, setBusy] = useState(false), [retry, setRetry] = useState<SelectionWrite | null>(null)
  const active = useRef<symbol | null>(null), mounted = useRef(false), controllers = useRef(new Set<AbortController>())
  const rejectedRequest = useRef<string | null>(null)
  const sessionCurrent = () => mounted.current && auth.isCurrentSession(scope.userId, epoch, auth.user?.roleId, auth.user?.restaurantId || '')
  async function perform(work: (signal: AbortSignal, current: () => boolean) => Promise<void>) {
    if (active.current || !sessionCurrent()) return
    const owner = Symbol(), controller = new AbortController()
    active.current = owner; controllers.current.add(controller); setBusy(true); setError(''); setNotice('')
    const current = () => sessionCurrent() && active.current === owner && !controller.signal.aborted
    try { await work(controller.signal, current) }
    catch (e) { if (current()) { if (denied(e)) { setPhase('denied'); setSaved(null); setDraft([]); setArchived(null); setArchivedNew([]); setArchivedSubmission(null); setLatest(null); setRetry(null) } else setPhase(previous => previous === 'loading' ? 'idle' : previous); setError(denied(e) ? 'denied' : e instanceof SelectionRecoveryError ? e.key : 'loadFailed') } }
    finally { controllers.current.delete(controller); if (active.current === owner) { active.current = null; if (sessionCurrent()) setBusy(false) } }
  }
  function accept(receipt: SelectionReceipt, current: () => boolean) {
    if (!current()) return
    const intent = readSelectionIntent(scope)
    if (intent?.requestId === receipt.requestId) validateSelectionAppliedRevision(receipt, intent.expectedRevision)
    clearSelectionIntent(scope, receipt.requestId)
    setSaved(receipt.selection); setDraft(draftFromSelection(receipt.selection)); setEditing(false); setLatest(null); setRetry(null); setPhase('idle'); setNotice('success')
  }
  // Paketin bağladığı redaktəni göstərmir, lakin təsdiqlənməmiş qaralamanı ayrıca saxlayır.
  function showReadOnlySelection(value: SelectionSnapshot, archiveOpenDraft = true) {
    if (archiveOpenDraft && editing && saved && selectionDraftChanged(saved, draft)) {
      setArchived(draft.flatMap(d => {
        const line = saved.items.find(item => item.itemId === d.itemId)
        return line ? [{ ...line, ...d }] : []
      }))
      setArchivedNew(draft.filter(d => !saved.items.some(item => item.itemId === d.itemId)))
    }
    setSaved(value); setDraft(draftFromSelection(value)); setLatest(null); setEditing(false); setPhase('idle'); setRetry(null)
  }
  // Tapılmış nəticə üstün gəlir; paket rəddindən sonra 404 təkbaşına yazıya icazə vermir.
  async function recover(requestId: string, signal: AbortSignal, current: () => boolean): Promise<SelectionWrite | null> {
    setPhase('unknown'); setRetry(null)
    try { const receipt = await selectionApi.recover(scope.restaurantId, scope.reservationId, requestId, signal); if (current()) accept(receipt, current) }
    catch (e) {
      if (!current()) return null
      if (denied(e)) throw e
      setError('unknown')
      if (!missing(e)) return null
      const intent = readSelectionIntent(scope)
      if (rejectedRequest.current === requestId || hasSelectionPackageRejection(scope, requestId)) {
        if (!(e instanceof ApiError) || selectionErrorCode(e) !== 'PreselectionRequestNotFound') return null
        const value = await selectionApi.get(scope.restaurantId, scope.reservationId, viewer, signal)
        if (!current() || readSelectionPointer(scope) !== requestId) return null
        if (value.mode === 'readOnly' && value.readOnlyReasonCode === packageUnavailable) {
          setSaved(value); setEditing(false)
          const submission = archiveRejectedSelectionIntent(scope, requestId)
          if (submission === null) return null
          setArchivedSubmission(submission)
          clearSelectionIntent(scope, requestId); showReadOnlySelection(value, false); setError(''); return null
        }
        if (!value.active || value.mode === 'readOnly' || value.readOnlyReasonCode === packageUnavailable || intent?.requestId !== requestId) {
          setSaved(value); return null
        }
        if (value.revision !== intent.expectedRevision || !validSelectionDraft(value, intent.items, value.maxNoteLength)) {
          if (!saved) setSaved(value)
          setDraft(intent.items)
          clearSelectionIntent(scope, requestId); setLatest(value); setReviewTitle('reviewRequired'); setPhase('conflict'); setError('conflictHint'); return null
        }
        setSaved(value)
      }
      if (intent?.requestId === requestId) { setRetry(intent); return intent }
    }
    return null
  }
  useEffect(() => {
    mounted.current = true
    void perform(async (signal, current) => {
      try {
        const value = await selectionApi.get(scope.restaurantId, scope.reservationId, viewer, signal)
        if (!current()) return
        setSaved(value); setDraft(draftFromSelection(value)); setPhase('idle')
        if (viewer === 'customer') setArchivedSubmission(readSelectionDraftArchive(scope))
      } catch (e) { if (!current()) return; if (missing(e)) { setPhase('idle'); return } throw e }
      if (viewer === 'customer' && current()) { const pending = readSelectionPointer(scope); if (pending) await recover(pending, signal, current) }
    })
    return () => { mounted.current = false; active.current = null; for (const controller of controllers.current) controller.abort(); controllers.current.clear() }
  }, [])
  useEffect(() => {
    const storage = (event: StorageEvent) => {
      if (event.key === selectionPackageRejectionKey(scope) && viewer === 'customer') {
        setRetry(previous => previous?.requestId === event.newValue ? null : previous)
        return
      }
      if (event.key !== selectionPointerKey(scope) || !sessionCurrent() || active.current || viewer !== 'customer') return
      void perform(async (signal, current) => {
        const pending = readSelectionPointer(scope)
        if (pending) await recover(pending, signal, current)
        else {
          const value = await selectionApi.get(scope.restaurantId, scope.reservationId, viewer, signal)
          if (!current()) return
          if (value.mode === 'readOnly' && value.readOnlyReasonCode === packageUnavailable) showReadOnlySelection(value)
          else { setLatest(value); setReviewTitle('conflict'); setPhase('conflict') }
        }
      })
    }
    window.addEventListener('storage', storage)
    return () => window.removeEventListener('storage', storage)
  }, [])
  async function send(body: SelectionWrite, signal: AbortSignal, current: () => boolean) {
    if (!current()) return
    storeSelectionIntent(scope, body)
    setPhase('unknown'); setRetry(null)
    try { const receipt = await selectionApi.update(scope.restaurantId, scope.reservationId, body, signal); if (current()) accept(receipt, current) }
    catch (e) {
      if (!current()) return
      if (denied(e)) throw e
      if (e instanceof ApiError && e.statusCode === 409 && selectionErrorCode(e) === packageUnavailable) {
        rejectedRequest.current = body.requestId
        rememberSelectionPackageRejection(scope, body.requestId)
        await recover(body.requestId, signal, current)
        return
      }
      if (e instanceof ApiError && selectionErrorCode(e) === 'PreselectionRequestConflict') {
        const value = await selectionApi.get(scope.restaurantId, scope.reservationId, viewer, signal)
        if (current()) { clearSelectionIntent(scope, body.requestId); setLatest(value); setReviewTitle('reviewRequired'); setPhase('conflict'); setError('invalidDraft') }
        return
      }
      if (e instanceof ApiError && [400, 409].includes(e.statusCode)) {
        // A rejected write is not a success. Reconcile the same request before releasing its identity.
        try { const receipt = await selectionApi.recover(scope.restaurantId, scope.reservationId, body.requestId, signal); if (current()) accept(receipt, current); return }
        catch (lookup) { if (!current()) return; if (denied(lookup)) throw lookup; if (!missing(lookup)) { setError('unknown'); return } }
        const value = await selectionApi.get(scope.restaurantId, scope.reservationId, viewer, signal)
        if (!current()) return
        clearSelectionIntent(scope, body.requestId); setLatest(value); setReviewTitle(selectionErrorCode(e) === 'PreselectionRevisionConflict' ? 'conflict' : 'reviewRequired'); setPhase('conflict'); setError(selectionRejectionKey(e) || 'failed'); return
      }
      setError('unknown')
    }
  }
  const canEdit = viewer === 'customer' && saved?.active && saved.mode !== 'readOnly' && phase === 'idle' && !busy
  const canRetry = Boolean(retry) && saved?.readOnlyReasonCode !== packageUnavailable
  const refresh = () => void perform(async (signal, current) => {
    const pending = viewer === 'customer' ? readSelectionPointer(scope) : null
    if (pending) { await recover(pending, signal, current); return }
    const value = await selectionApi.get(scope.restaurantId, scope.reservationId, viewer, signal)
    if (current()) {
      if (viewer === 'customer') setArchivedSubmission(readSelectionDraftArchive(scope))
      if (value.mode === 'readOnly' && value.readOnlyReasonCode === packageUnavailable) showReadOnlySelection(value)
      else if (editing) { setLatest(value); setReviewTitle('conflict'); setPhase('conflict') }
      else { setSaved(value); setDraft(draftFromSelection(value)); setPhase('idle') }
    }
  })
  const save = () => {
    if (!canEdit || !saved || !editing || !validSelectionDraft(saved, draft, saved.maxNoteLength) || !selectionDraftChanged(saved, draft)) return
    void perform((signal, current) => withSelectionLock(scope, async () => {
      if (!current()) return
      const pending = readSelectionPointer(scope)
      if (pending) { await recover(pending, signal, current); return }
      await send({ requestId: crypto.randomUUID(), expectedRevision: saved.revision, items: draft }, signal, current)
    }))
  }
  const retrySame = () => { if (!retry || !canRetry) return; void perform((signal, current) => withSelectionLock(scope, async () => {
    if (!current() || readSelectionPointer(scope) !== retry.requestId) return
    const next = await recover(retry.requestId, signal, current)
    if (current() && next && readSelectionPointer(scope) === next.requestId) await send(next, signal, current)
  })) }
  return { saved, draft, archived, archivedNew, archivedSubmission, latest, editing, phase, busy, error: error ? text(error) : '', notice: notice ? text(notice) : '', reviewTitle, canEdit: Boolean(canEdit), retry: canRetry, refresh, save, retrySame,
    edit: () => { if (canEdit && saved) { setDraft(draftFromSelection(saved)); setEditing(true); setNotice(''); setError('') } },
    cancel: () => { if (!busy && phase === 'idle') { setEditing(false); if (saved) setDraft(draftFromSelection(saved)); setError('') } },
    change: (value: SelectionDraftLine[]) => { if (canEdit && editing && saved && validSelectionDraft(saved, value, saved.maxNoteLength)) { setDraft(value); setNotice('') } },
    restart: () => { if (latest && saved && !busy) { setArchived(draft.flatMap(d => { const line = saved.items.find(l => l.itemId === d.itemId); return line ? [{ ...line, ...d }] : [] })); setArchivedNew(draft.filter(d => !saved.items.some(l => l.itemId === d.itemId))); setSaved(latest); setDraft(draftFromSelection(latest)); setLatest(null); setPhase('idle'); setEditing(false); setError('') } },
  }
}
