import { ChevronDown, Eye, Pencil, Plus, RefreshCw, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { announcementApi, parseAnnouncementDraft } from '../../features/announcements/announcementApi'
import { useNavigate } from 'react-router-dom'
import type { AdminAnnouncement } from '../../features/announcements/types/AdminAnnouncement'
import type { AnnouncementDraft } from '../../features/announcements/types/AnnouncementDraft'
import type { AnnouncementCapabilities } from '../../features/announcements/types/AnnouncementCapabilities'
import { AnnouncementEditor } from '../../features/announcements/AnnouncementEditor'
import { AnnouncementDialog } from '../../features/announcements/AnnouncementDialog'
import { isAnnouncementInternalPath } from '../../features/announcements/announcementInternalPath'
import { clearAnnouncementRecovery, readAnnouncementRecovery, saveAnnouncementRecovery } from '../../features/announcements/announcementRecovery'
import { clearAnnouncementEditor, readAnnouncementEditor, saveAnnouncementEditor } from '../../features/announcements/announcementEditorStorage'
import type { AnnouncementRecovery } from '../../features/announcements/types/AnnouncementRecovery'
import { ApiError } from '../../shared/api/httpClient'
import { useAuth } from '../../shared/auth/AuthContext'
import { decodeJwtPayload } from '../../shared/auth/jwt'
import { getAccessToken } from '../../shared/auth/tokenStorage'
import { roleLabel } from '../../shared/i18n/roleLabel'
import { Badge } from '../../shared/ui/Badge'
import { Button } from '../../shared/ui/Button'
import { ConfirmDialog } from '../../shared/ui/ConfirmDialog'
import { PageHeader } from '../../shared/ui/PageHeader'
import { StatusMessage } from '../../shared/ui/StatusMessage'

// The existing beforeId query is an Int32; its upper bound is a wire-type limit.
const maximumAnnouncementCursor = 2_147_483_647

export function AnnouncementsPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { user, scopeRevision, isProfileVerified, isCurrentSession } = useAuth()
  const [items, setItems] = useState<AdminAnnouncement[]>([])
  const [capabilities, setCapabilities] = useState<AnnouncementCapabilities | null>(null)
  const [restaurantValid, setRestaurantValid] = useState(true), [pathError, setPathError] = useState(false)
  const [recovery, setRecovery] = useState<AnnouncementRecovery | null>(null), recoveryRef = useRef<AnnouncementRecovery | null>(null)
  const [storageError, setStorageError] = useState(false), [reconcileItem, setReconcileItem] = useState<AdminAnnouncement | null>(null)
  const [cursor, setCursor] = useState<number>()
  const [next, setNext] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [leaveRequested, setLeaveRequested] = useState(false), [leaveTarget, setLeaveTarget] = useState<string | null>(null)
  const leaveAfterSave = useRef(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [conflict, setConflict] = useState(false)
  const [editing, setEditing] = useState(false)
  const [editorRevision, setEditorRevision] = useState(0)
  const [restoredScope, setRestoredScope] = useState<string | null>(null)
  const [restoreRevision, setRestoreRevision] = useState(0)
  const [existing, setExisting] = useState<AdminAnnouncement>()
  const [draft, setDraft] = useState<AnnouncementDraft>(emptyDraft)
  const [expiry, setExpiry] = useState('')
  const [language, setLanguage] = useState<'az' | 'en' | 'ru'>('az')
  const [confirmation, setConfirmation] = useState<{ item: AdminAnnouncement; published: boolean } | null>(null)
  const scope = `${user?.userId}:${scopeRevision}:${user?.roleId}:${user?.restaurantId}`
  const sessionId = decodeJwtPayload(getAccessToken())?.sessionId
  const storageKey = user?.roleId === '1' && typeof sessionId === 'string' && sessionId ? `ecafe.announcementWrite.v1:${user.userId}:${sessionId}` : null
  const editorStorageKey = user?.roleId === '1' && typeof sessionId === 'string' && sessionId ? `ecafe.announcementEditor.v1:${user.userId}:${sessionId}` : null
  const scopeRef = useRef(scope); scopeRef.current = scope
  const mounted = useRef(true)
  const loadRef = useRef<AbortController | null>(null)
  const writeRef = useRef<AbortController | null>(null)
  const ownsSession = () => mounted.current && scopeRef.current === scope && Boolean(user && isCurrentSession(user.userId, scopeRevision.split(':')[0], user.roleId, user.restaurantId))
  const current = (controller: AbortController) => mounted.current && scopeRef.current === scope && !controller.signal.aborted && ownsSession()
  async function load(before?: number) {
    loadRef.current?.abort()
    const controller = new AbortController(); loadRef.current = controller
    setLoading(true)
    try {
      const [page, limits] = await Promise.all([announcementApi.list(before, controller.signal), announcementApi.capabilities(controller.signal)])
      if (!current(controller)) return undefined
      setItems(page.items); setNext(page.hasMore ? page.nextBeforeId : null); setCapabilities(limits); setCursor(before)
      return page.items
    } catch (err) { if (current(controller)) { setError(errorKey(err)); setCapabilities(null) }; return undefined }
    finally { if (current(controller)) setLoading(false) }
  }
  useEffect(() => {
    mounted.current = true
    writeRef.current = null; setBusy(false)
    setRestoredScope(null)
    if (isProfileVerified) {
      try {
        if (!storageKey || !editorStorageKey) throw Error('No scoped recovery storage')
        const pending = readAnnouncementRecovery(storageKey)
        recoveryRef.current = pending; setRecovery(pending); setStorageError(false)
        if (pending) { setExisting(pending.existing ?? undefined); setDraft(pending.draft); setExpiry(pending.draft.expiresAtUtc ? new Date(pending.draft.expiresAtUtc).toISOString().slice(0, 16) : ''); setEditing(true); setRestoredScope(scope); void load() }
        else {
          const saved = readAnnouncementEditor(editorStorageKey)
          const capturedScope = scope
          // Existing rows are re-read through the real paginated API before restoring controls.
          // The maximum ID, if present, is on the first page; never overflow the exclusive cursor.
          void load(saved?.existing && saved.existing.id < maximumAnnouncementCursor ? saved.existing.id + 1 : undefined).then(rows => {
            if (!rows || !mounted.current || scopeRef.current !== capturedScope || !ownsSession()) return
            if (saved) {
              setExisting(saved.existing ?? undefined); setDraft(saved.draft); setExpiry(saved.expiry); setLanguage(saved.language)
              setRestaurantValid(saved.draft.restaurantId === null); setEditorRevision(value => value + 1); setEditing(true)
              const latest = saved.existing && rows.find(row => row.id === saved.existing?.id)
              if (saved.existing && (!latest || latest.version !== saved.existing.version || latest.isPublished !== saved.existing.isPublished)) { setConflict(true); setError(latest ? 'changed' : 'notFound') }
            }
            setRestoredScope(capturedScope)
          })
        }
      } catch { setStorageError(true); void load() }
    }
    return () => { mounted.current = false; loadRef.current?.abort(); writeRef.current?.abort() }
    // Protected parent also keys this page by authenticated profile/session.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, isProfileVerified, restoreRevision])
  useEffect(() => {
    if (restoredScope !== scope || !editorStorageKey || !isProfileVerified || !ownsSession() || recoveryRef.current || storageError) return
    try {
      if (editing) saveAnnouncementEditor(editorStorageKey, { draft, existing: existing ?? null, expiry, language })
      else clearAnnouncementEditor(editorStorageKey)
    } catch { setStorageError(true) }
    // Scope ownership is checked again before touching session-scoped draft storage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, restoredScope, editorStorageKey, isProfileVerified, editing, draft, existing, expiry, language, storageError])
  function edit(item?: AdminAnnouncement) {
    if (recoveryRef.current) { if (item) setReconcileItem(item); return }
    setExisting(item); setEditing(true); setError(''); setSuccess(''); setConflict(false)
    setLanguage('az'); setPathError(false)
    setEditorRevision(value => value + 1)
    setRestaurantValid(!item?.restaurantId)
    setDraft(item ? draftOf(item) : emptyDraft())
    setExpiry(item?.expiresAtUtc ? new Date(item.expiresAtUtc).toISOString().slice(0, 16) : '')
  }
  async function write(operation: (signal: AbortSignal) => Promise<AdminAnnouncement>, body: AnnouncementDraft, target: AdminAnnouncement | undefined, action: AnnouncementRecovery['action'], exitAfterSave = false) {
    if (writeRef.current || uploading || recoveryRef.current || storageError || !storageKey || user?.roleId !== '1' || !ownsSession()) return
    let pending: AnnouncementRecovery
    try { pending = saveAnnouncementRecovery(storageKey, { nonce: crypto.randomUUID(), action, draft: body, existing: target ?? null }) }
    catch { setStorageError(true); return }
    recoveryRef.current = pending
    const controller = new AbortController(); writeRef.current = controller
    setBusy(true); setError(''); setSuccess('')
    try {
      const item = await operation(controller.signal)
      if (!current(controller)) return
      clearAnnouncementRecovery(storageKey, pending); recoveryRef.current = null; setRecovery(null)
      setItems(rows => rows.some(row => row.id === item.id) ? rows.map(row => row.id === item.id ? item : row) : [item, ...rows])
      setExisting(item); setDraft(draftOf(item)); setExpiry(item.expiresAtUtc ? new Date(item.expiresAtUtc).toISOString().slice(0, 16) : '')
      setEditing(true); setConfirmation(null); setConflict(false); setSuccess('saved')
      if (exitAfterSave) leave()
    } catch (err) {
      if (!current(controller)) return
      const key = errorKey(err); setError(key); setConfirmation(null)
      if (err instanceof ApiError && [400, 404, 409, 429].includes(err.statusCode)) {
        try { clearAnnouncementRecovery(storageKey, pending); recoveryRef.current = null; setRecovery(null) } catch { setStorageError(true) }
      } else { setRecovery(pending); setExisting(pending.existing ?? undefined); setDraft(pending.draft); setExpiry(pending.draft.expiresAtUtc ? new Date(pending.draft.expiresAtUtc).toISOString().slice(0, 16) : ''); setEditing(true) }
      if (key === 'changed' || key === 'mustBeDraft') { setConflict(true); await load(cursor) }
    } finally { if (current(controller)) { writeRef.current = null; setBusy(false) } }
  }
  function save(event: FormEvent) {
    event.preventDefault()
    const exitAfterSave = leaveAfterSave.current; leaveAfterSave.current = false
    if (existing?.isPublished || conflict || uploading || recoveryRef.current || storageError || !restaurantValid) return
    const allowed = capabilities?.roleIds || []
    if (!draft.roleIds.length || draft.roleIds.some(role => !allowed.includes(role))) { setError('required'); return }
    if (draft.destination === 'InternalLink' && (!isAnnouncementInternalPath(draft.targetPath) || draft.targetPath.length > (capabilities?.maximumTargetPathLength ?? 0))) { setPathError(true); document.querySelector<HTMLInputElement>('[data-announcement-path]')?.focus(); return }
    const originalExpiry = existing?.expiresAtUtc
    const expiresAtUtc = expiry ? new Date(originalExpiry && expiry === new Date(originalExpiry).toISOString().slice(0, 16) ? originalExpiry : `${expiry}:00Z`) : null
    if (expiresAtUtc && Number.isNaN(expiresAtUtc.getTime())) { setError('invalidExpiry'); return }
    const body = { ...draft, texts: draft.texts.map(text => ({ ...text, title: text.title.trim(), body: text.body.trim(), ...(Object.hasOwn(text, 'buttonLabel') ? { buttonLabel: text.buttonLabel?.trim() || null } : {}) })), expiresAtUtc: expiresAtUtc?.toISOString() || null }
    try { parseAnnouncementDraft(body) } catch { setError('invalid'); return }
    void write(signal => announcementApi.save(body, existing, signal), body, existing, 'save', exitAfterSave)
  }
  const readOnly = Boolean(existing?.isPublished || recovery || storageError)
  const unsaved = JSON.stringify(draft) !== JSON.stringify(existing ? draftOf(existing) : emptyDraft()) || expiry !== (existing?.expiresAtUtc ? new Date(existing.expiresAtUtc).toISOString().slice(0, 16) : '')
  function leave() {
    if (!ownsSession()) return
    try { if (editorStorageKey && !recoveryRef.current) clearAnnouncementEditor(editorStorageKey) } catch { setStorageError(true); return }
    setLeaveRequested(false); setEditing(false); setError(''); setSuccess('')
    if (leaveTarget) navigate(leaveTarget)
  }
  function requestLeave(target: string | null = null) {
    if (busy || uploading) return
    setLeaveTarget(target)
    if (unsaved && !recoveryRef.current) setLeaveRequested(true)
    else { setEditing(false); setError(''); setSuccess(''); if (target) navigate(target) }
  }
  useEffect(() => {
    if (!editing || !(unsaved || recovery || busy || uploading)) return
    const unload = (event: BeforeUnloadEvent) => { if (ownsSession()) { event.preventDefault(); event.returnValue = '' } }
    const anchor = (event: MouseEvent) => {
      if (!ownsSession() || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !(event.target instanceof Element)) return
      const link = event.target.closest<HTMLAnchorElement>('a[href]')
      if (!link || link.target === '_blank' || link.hasAttribute('download')) return
      const url = new URL(link.href, location.href)
      if (url.origin !== location.origin || url.pathname + url.search + url.hash === location.pathname + location.search + location.hash) return
      event.preventDefault(); event.stopPropagation(); requestLeave(url.pathname + url.search + url.hash)
    }
    window.addEventListener('beforeunload', unload); document.addEventListener('click', anchor, true)
    return () => { window.removeEventListener('beforeunload', unload); document.removeEventListener('click', anchor, true) }
    // Native unload and explicit in-app exits do not modify auth or browser history.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, editing, unsaved, recovery, busy, uploading])
  function confirmPublish() {
    if (!confirmation || conflict || uploading || !capabilities || recoveryRef.current || storageError) return
    if (editing && unsaved && confirmation.published && confirmation.item.id === existing?.id) { setError('saveBeforePublish'); setConfirmation(null); return }
    if (confirmation.published && confirmation.item.texts.some(text => !text.title.trim() || !text.body.trim())) { setError('required'); setConfirmation(null); return }
    if (confirmation.published && confirmation.item.expiresAtUtc && Date.parse(confirmation.item.expiresAtUtc) <= Date.now()) { setError('invalidExpiry'); setConfirmation(null); return }
    void write(signal => announcementApi.publish(confirmation.item, confirmation.published, signal), draftOf(confirmation.item), confirmation.item, confirmation.published ? 'publish' : 'unpublish')
  }
  if (!isProfileVerified) return <main className="admin-page"><PageHeader title={t('ui.announcements.management')} /><p role="status">{t('ui.announcements.loading')}</p></main>
  return <main className="admin-page announcement-admin">
    <PageHeader title={t(editing ? existing ? 'ui.announcementEditor.editTitle' : 'ui.announcementEditor.createTitle' : 'ui.announcements.management')} action={editing ? <Button variant="secondary" disabled={busy || uploading} onClick={() => requestLeave()}><Undo2 size={18} />{t('ui.announcements.back')}</Button> : <Button disabled={loading || !capabilities || Boolean(recovery) || storageError} onClick={() => edit()}><Plus size={18} />{t('ui.announcements.new')}</Button>} />
    {storageError ? <StatusMessage tone="danger" autoHideMs={false}>{t('ui.announcements.recoveryUnavailable')}</StatusMessage> : null}
    {recovery ? <section className="announcement-recovery" role="status"><p>{t('ui.announcements.unknownWrite')}</p><Button type="button" variant="secondary" disabled={loading || busy} onClick={() => { setEditing(false); void load() }}>{t('ui.announcements.checkRecords')}</Button>{!editing ? <Button type="button" variant="ghost" onClick={() => setEditing(true)}>{t('ui.announcements.resumeDraft')}</Button> : null}</section> : null}
    {error ? <StatusMessage tone="danger" autoHideMs={false}>{t(`ui.announcements.${error}`)}</StatusMessage> : null}
    {success ? <StatusMessage tone="success">{t(`ui.announcements.${success}`)}</StatusMessage> : null}
    {conflict ? <Button variant="secondary" disabled={busy || loading} onClick={() => { const item = items.find(row => row.id === existing?.id); if (item) edit(item); else { setEditing(false); setConflict(false) } }}><RefreshCw size={18} />{t('ui.announcements.reloadLatest')}</Button> : null}
    {editing ? <AnnouncementEditor key={`${scope}:${editorRevision}`} draft={draft} existing={existing} expiry={expiry} language={language} capabilities={capabilities}
      disabled={readOnly || busy || uploading || conflict} busy={busy || uploading} uploading={uploading} unconfirmed={Boolean(recovery) || storageError} conflict={conflict} pathError={pathError} restaurantValid={restaurantValid} unsaved={unsaved}
      transitionBlocked={busy || uploading || conflict || Boolean(recovery) || storageError || !capabilities || !existing?.isPublished && !restaurantValid} editorKey={`${scope}:${editorRevision}`}
      current={ownsSession} onDraftChange={value => { setPathError(false); setDraft(value) }} onExpiryChange={setExpiry} onLanguageChange={setLanguage}
      onRestaurantValidityChange={setRestaurantValid} onSave={save} onUploadBusyChange={setUploading}
      onPublish={() => { if (existing) setConfirmation({ item: existing, published: !existing.isPublished }) }} /> : <>
      <div className="announcement-admin-toolbar"><span>{t('ui.announcements.records', { count: items.length })}</span><Button variant="secondary" disabled={loading} onClick={() => { setError(''); if (restoredScope !== scope && !recovery) setRestoreRevision(value => value + 1); else void load(undefined) }}><RefreshCw size={18} />{t('ui.announcements.refresh')}</Button></div>
      <div className="announcement-admin-list">{items.map(item => { const text = item.texts.find(text => text.language === i18n.resolvedLanguage) || item.texts[0]; return <article className="announcement-admin-item" key={item.id}>
        <header><h2>{text.title}</h2><Badge tone={item.isPublished ? 'success' : 'neutral'}>{t(item.isPublished ? 'ui.announcements.published' : 'ui.announcements.draft')} · v{item.version}</Badge></header><p>{text.body}</p><small>{item.roleIds.map(role => roleLabel(role)).join(', ')}</small>
        <small>{item.restaurantId ? t('ui.announcements.restaurantReference', { id: item.restaurantId }) : t('ui.announcements.allRestaurants')}</small>
        <div className="announcement-admin-actions"><Button variant="secondary" onClick={() => edit(item)}>{item.isPublished ? <Eye size={18} /> : <Pencil size={18} />}{t(item.isPublished ? 'ui.announcements.preview' : 'ui.announcements.edit')}</Button>{item.isPublished ? <Button variant="secondary" disabled={busy || !capabilities || Boolean(recovery) || storageError} onClick={() => setConfirmation({ item, published: false })}><Undo2 size={18} />{t('ui.announcements.unpublish')}</Button> : null}</div>
      </article> })}</div>
      {!loading && !error && !items.length ? <p>{t('ui.announcements.empty')}</p> : null}
      {loading ? <p role="status">{t('ui.announcements.loading')}</p> : null}
      {next ? <Button variant="secondary" disabled={loading} onClick={() => void load(next)}><ChevronDown size={18} />{t('ui.announcements.older')}</Button> : null}
    </>}
    <ConfirmDialog isOpen={Boolean(confirmation)} isDanger={confirmation?.published === false} title={t(confirmation?.published ? 'ui.announcements.publish' : 'ui.announcements.unpublish')} message={t('ui.announcements.releaseConfirmation')} confirmDisabled={busy} onCancel={() => { if (!writeRef.current) setConfirmation(null) }} onConfirm={confirmPublish} />
    {leaveRequested ? <AnnouncementDialog title={t('ui.announcementEditor.leaveTitle')} onClose={() => setLeaveRequested(false)}><p>{t('ui.announcementEditor.leaveMessage')}</p><footer>
      <Button type="button" variant="secondary" onClick={() => setLeaveRequested(false)}>{t('ui.announcementEditor.stay')}</Button>
      <Button type="button" variant="ghost" disabled={busy || uploading || Boolean(recovery)} onClick={leave}>{t('ui.announcementEditor.discard')}</Button>
      <Button type="button" disabled={readOnly || busy || uploading || conflict || !restaurantValid || !capabilities} onClick={() => { setLeaveRequested(false); leaveAfterSave.current = true; document.querySelector<HTMLFormElement>('.announcement-editor')?.requestSubmit() }}>{t('ui.announcementEditor.saveAndLeave')}</Button>
    </footer></AnnouncementDialog> : null}
    <ConfirmDialog isOpen={Boolean(reconcileItem)} title={t('ui.announcements.useExisting')} message={t('ui.announcements.reconcileExplanation')} onCancel={() => setReconcileItem(null)} onConfirm={() => {
      if (!reconcileItem || !storageKey || !recovery || !ownsSession()) return
      try { clearAnnouncementRecovery(storageKey, recovery); recoveryRef.current = null; setRecovery(null); setReconcileItem(null); edit(reconcileItem) } catch { setStorageError(true) }
    }} />
  </main>
}
function emptyDraft(): AnnouncementDraft { return { destination: 'InternalLink', restaurantId: null, targetPath: '', roleIds: [5], texts: ['az', 'en', 'ru'].map(language => ({ language: language as 'az' | 'en' | 'ru', title: '', body: '', buttonLabel: null })), expiresAtUtc: null, imageFileId: null } }
function draftOf(item: AdminAnnouncement): AnnouncementDraft { return { destination: item.destination, restaurantId: item.restaurantId, targetPath: item.targetPath, roleIds: [...item.roleIds], texts: item.texts.map(text => ({ ...text })), expiresAtUtc: item.expiresAtUtc, ...(Object.hasOwn(item, 'imageFileId') ? { imageFileId: item.imageFileId } : {}) } }
function errorKey(error: unknown) {
  if (!(error instanceof ApiError)) return 'failed'
  const code = String(error.code)
  if (code === 'AnnouncementChanged' || code === '5202') return 'changed'
  if (code === 'AnnouncementMustBeDraft' || code === '5203') return 'mustBeDraft'
  if (code === 'AnnouncementNotFound' || code === '5200' || error.statusCode === 404) return 'notFound'
  if (code === 'AnnouncementInvalid' || code === '5201') return 'invalid'
  if ([401, 403].includes(error.statusCode)) return 'denied'
  if (error.statusCode === 429) return 'rateLimited'
  return 'failed'
}
