import { ArrowLeft, EyeOff, Pencil, Plus, RefreshCw, Send } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { CampaignDraftForm } from './CampaignDraftForm'
import type { Campaign } from './Campaign'
import type { CampaignDraft } from './CampaignDraft'
import type { CampaignRequest } from './CampaignRequest'
import type { CampaignPage } from './CampaignPage'
import { campaignApi } from './campaignApi'
import { normalizeCampaignTranslations } from './campaignTranslations'
import { campaignIntentKey, clearCampaignIntent, readCampaignIntent, storeCampaignIntent } from './campaignIntent'
import { useCampaignFeed } from './useCampaignFeed'
import { ApiError } from '../../shared/api/httpClient'
import { useAuth } from '../../shared/auth/AuthContext'
import { decodeJwtPayload } from '../../shared/auth/jwt'
import { getAccessToken } from '../../shared/auth/tokenStorage'
import { Button } from '../../shared/ui/Button'
import { StatusMessage } from '../../shared/ui/StatusMessage'

export function RestaurantCampaignManager({ rid }: { rid: number }) {
  const auth = useAuth(), { t } = useTranslation(), tr = (key: string) => t('ui.restaurantCampaigns.' + key)
  const feed = useCampaignFeed(rid, false)
  const [selected, setSelected] = useState<Campaign | null | undefined>(undefined)
  const [busy, setBusy] = useState(false), [notice, setNotice] = useState(''), [error, setError] = useState('')
  const [blocked, setBlocked] = useState(false), [intent, setIntent] = useState<CampaignRequest | null>(null)
  const [confirm, setConfirm] = useState<{ campaign: Campaign; publish: boolean } | null>(null)
  const [pendingCampaignId, setPendingCampaignId] = useState<number | null>(null)
  const [limits, setLimits] = useState<CampaignPage['limits']>()
  const [recoveredDraft, setRecoveredDraft] = useState<CampaignDraft | null>(null)
  const [imageUrl, setImageUrl] = useState<{ id: number; version: number; url: string } | null>(null)
  const mounted = useRef(false), request = useRef<AbortController | null>(null), lock = useRef(false)
  const confirmHeading = useRef<HTMLHeadingElement>(null), pageHeading = useRef<HTMLHeadingElement>(null), confirmTrigger = useRef<HTMLButtonElement | null>(null)
  const claims = decodeJwtPayload(getAccessToken() || ''), sid = typeof claims?.sessionId === 'string' ? claims.sessionId : ''
  const storageKey = sid ? campaignIntentKey(auth.user!.userId, sid, rid) : ''
  const current = (signal: AbortSignal) => mounted.current && !signal.aborted && auth.isCurrentSession(auth.user!.userId, auth.scopeRevision.split(':')[0], '3', String(rid))
  useEffect(() => {
    mounted.current = true
    try { const saved = storageKey ? readCampaignIntent(storageKey) : null; if (saved) { setIntent(saved); setBlocked(true); setError('uncertain') } }
    catch { setBlocked(true); setError('recoveryInvalid') }
    return () => { mounted.current = false; request.current?.abort() }
  }, [storageKey])
  useEffect(() => { if (confirm) confirmHeading.current?.focus() }, [confirm])
  useEffect(() => { if (feed.page?.limits) setLimits(feed.page.limits) }, [feed.page?.limits])
  useEffect(() => {
    setImageUrl(null)
    if (!selected?.imageFileId || !selected.version) return
    const c = new AbortController(); let url: string | null = null
    void campaignApi.image(rid, selected.id, c.signal).then(blob => {
      if (!current(c.signal)) return
      url = URL.createObjectURL(blob); setImageUrl({ id: selected.id, version: selected.version!, url })
    }).catch(() => {})
    return () => { c.abort(); if (url) URL.revokeObjectURL(url) }
  }, [selected?.id, selected?.version])
  async function mutate(action: (signal: AbortSignal) => Promise<void>) {
    if (lock.current) return
    const c = new AbortController(); request.current = c
    if (!current(c.signal)) return
    lock.current = true; setBusy(true); setNotice(''); setError('')
    try { await action(c.signal) }
    catch (caught) {
      if (!current(c.signal)) return
      const code = caught instanceof ApiError ? String(caught.code) : ''
      const denied = caught instanceof ApiError && [401, 403].includes(caught.statusCode)
      if (caught instanceof ApiError && (caught.statusCode === 400 && code === 'CampaignInvalid' || caught.statusCode === 409 && code === 'FileNotFoundOrAlreadyAttached')) {
        try {
          const stored = readCampaignIntent(storageKey)
          if (stored) { clearCampaignIntent(storageKey, stored.requestId); setRecoveredDraft({ title: stored.title, description: stored.body, translations: stored.translations ?? undefined, imageFile: null, imageUrl: null, removeImage: false }); setSelected(null) }
          setIntent(null); setBlocked(false); setError(code === 'FileNotFoundOrAlreadyAttached' ? 'imageInvalid' : 'invalid')
        } catch { setError('recoveryInvalid'); setBlocked(true) }
        return
      }
      setError(denied ? 'denied' : code === 'CampaignChanged' ? 'changed' : code === 'CampaignRequestConflict' ? 'requestConflict' : 'saveFailed')
      setBlocked(true)
    } finally { lock.current = false; if (current(c.signal)) setBusy(false) }
  }
  async function save(draft: CampaignDraft) {
    if (blocked || !storageKey) return
    await mutate(async signal => {
      let fileId = draft.removeImage ? null : selected?.imageFileId ?? null
      if (draft.imageFile) {
        try { fileId = await campaignApi.upload(draft.imageFile, signal) }
        catch (caught) {
          if (!current(signal)) return
          if (caught instanceof ApiError && [401, 403].includes(caught.statusCode)) throw caught
          // No campaign request has been sent, so there is no campaign result to reconcile.
          setError('uploadFailed'); setBlocked(false)
          return
        }
      }
      if (!current(signal)) return
      const translations = normalizeCampaignTranslations(draft.translations)
      const body = { title: draft.title, body: draft.description, imageFileId: fileId, ...(translations !== undefined ? { translations } : {}) }
      let result: Campaign
      if (selected) result = await campaignApi.edit(rid, selected, body, signal)
      else {
        const pending = { ...body, requestId: crypto.randomUUID() }
        try { storeCampaignIntent(storageKey, pending) }
        catch { setError('recoveryInvalid'); setBlocked(true); return }
        setIntent(pending)
        result = await campaignApi.create(rid, pending, signal)
        if (!current(signal)) return
        clearCampaignIntent(storageKey, pending.requestId); setIntent(null)
      }
      if (!current(signal)) return
      setSelected(result); setNotice('saved'); await feed.reload()
    })
  }
  async function recover(retry = false) {
    if (!intent && !pendingCampaignId && !selected) return
    await mutate(async signal => {
      if (intent) {
        let result: Campaign
        try { result = await campaignApi.lookup(rid, intent.requestId, signal) }
        catch (e) { if (e instanceof ApiError && e.statusCode === 404 && retry) result = await campaignApi.create(rid, intent, signal); else { if (current(signal)) setError(e instanceof ApiError && e.statusCode === 404 ? 'notApplied' : 'uncertain'); return } }
        if (!current(signal)) return
        clearCampaignIntent(storageKey, intent.requestId); setIntent(null); setSelected(result); setNotice('recovered')
      } else if (pendingCampaignId || selected) {
        const targetId = pendingCampaignId ?? selected!.id
        const result = await campaignApi.detail(rid, targetId, signal)
        if (!current(signal)) return
        setSelected(result); setPendingCampaignId(null); setConfirm(null); setNotice('reviewCurrent'); pageHeading.current?.focus()
      }
      if (current(signal)) { setBlocked(false); await feed.reload() }
    })
  }
  const disabled = busy || blocked || Boolean(feed.error) || !storageKey
  const canRecover = Boolean(intent || pendingCampaignId || selected)
  const selectedImage = selected && imageUrl?.id === selected.id && imageUrl.version === selected.version ? imageUrl.url : null
  return <>
    <Link className="campaign-back" to={`/admin/restaurants/${rid}`}><ArrowLeft size={16} />{tr('back')}</Link>
    <header className="restaurant-campaign-heading"><div><h1 ref={pageHeading} tabIndex={-1}>{tr('heading')}</h1><p>{auth.user?.profiles.find(p => p.restaurantId === String(rid) && p.roleId === '3')?.restaurantName || '#' + rid}</p></div><Button type="button" disabled={disabled || !limits || selected === null} onClick={() => { setSelected(null); setRecoveredDraft(null); setNotice('') }}><Plus size={17} />{tr('new')}</Button></header>
    {error || feed.error ? <StatusMessage tone="danger" autoHideMs={false} dismissible={false}>{tr(error || feed.error!)}</StatusMessage> : null}
    {notice ? <StatusMessage tone="info" autoHideMs={false} dismissible={false}>{notice === 'published' ? t('ui.campaignDiscovery.queued') : tr(notice)}</StatusMessage> : null}
    {blocked && canRecover ? <div className="campaign-recovery"><Button type="button" variant="secondary" disabled={busy || error === 'recoveryInvalid'} onClick={() => void recover()}><RefreshCw size={16} />{tr('check')}</Button>{intent && error === 'notApplied' ? <Button type="button" disabled={busy} onClick={() => void recover(true)}>{tr('retrySame')}</Button> : null}</div> : null}
    {feed.loading && !feed.page ? <p role="status">{tr('loading')}</p> : null}
    {feed.error ? <Button type="button" variant="secondary" onClick={() => void feed.reload()}>{tr('retry')}</Button> : null}
    {selected !== undefined && limits ? <CampaignDraftForm key={`${selected?.id || 'new'}:${selected?.version || 0}`} initial={!selected && recoveredDraft ? recoveredDraft : { title: selected?.title || '', description: selected?.body || '', translations: selected?.translations ?? [], imageFile: null, imageUrl: selectedImage, removeImage: false }} editing={Boolean(selected)} hasStoredImage={Boolean(selected?.imageFileId)} rules={{ titleMaxLength: limits.titleMaxLength, descriptionMaxLength: limits.bodyMaxLength, translationLanguages: limits.translationLanguages, imageMaxBytes: 10 * 1024 * 1024, imageMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'] }} busy={busy} disabled={disabled} onSave={save} /> : null}
    {confirm ? <section className="campaign-publish-confirm" role="dialog" aria-modal="false" aria-label={tr(confirm.publish ? 'publish' : 'unpublish')} onKeyDown={event => { if (event.key === 'Escape' && !busy) { setConfirm(null); confirmTrigger.current?.focus() } }}>
      <h2 ref={confirmHeading} tabIndex={-1}>{tr(confirm.publish ? 'publishConfirm' : 'unpublishConfirm')}</h2><p>{confirm.campaign.title}</p>
      {confirm.publish ? <p>{t('ui.campaignDiscovery.broadcastNotice')}</p> : null}
      <Button type="button" disabled={disabled} onClick={() => void mutate(async signal => { setPendingCampaignId(confirm.campaign.id); const result = await campaignApi.publish(rid, confirm.campaign, confirm.publish, signal); if (!current(signal)) return; if (selected?.id === result.id) setSelected(result); setConfirm(null); setPendingCampaignId(null); setNotice(result.isPublished ? 'published' : 'unpublished'); pageHeading.current?.focus(); await feed.reload() })}>{tr('confirm')}</Button><Button type="button" variant="secondary" disabled={busy} onClick={() => { setConfirm(null); confirmTrigger.current?.focus() }}>{tr('cancel')}</Button>
    </section> : null}
    <div className="campaign-management-list">{feed.page?.items.map(item => <article key={item.id}><div><h2>{item.title}</h2><span>{tr(item.isPublished ? 'publishedState' : 'draftState')}</span></div><div className="campaign-row-actions"><Button type="button" variant="secondary" disabled={disabled} onClick={() => { setSelected(item); setNotice('') }}><Pencil size={16} />{tr('edit')}</Button><Button type="button" variant="secondary" disabled={disabled} onClick={event => { confirmTrigger.current = event.currentTarget; setConfirm({ campaign: item, publish: !item.isPublished }) }}>{item.isPublished ? <EyeOff size={16} /> : <Send size={16} />}{tr(item.isPublished ? 'unpublish' : 'publish')}</Button></div></article>)}</div>
    {feed.page?.items.length === 0 ? <p>{tr('managerEmpty')}</p> : null}
    {feed.page?.hasMore ? <Button type="button" variant="secondary" disabled={busy || feed.loading} onClick={() => void feed.more()}>{tr('moreCampaigns')}</Button> : null}
  </>
}
