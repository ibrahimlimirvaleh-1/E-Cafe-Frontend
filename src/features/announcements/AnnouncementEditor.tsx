import { ArrowLeft, ArrowRight, Eye, Save, Send, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { roleLabel } from '../../shared/i18n/roleLabel'
import { Badge } from '../../shared/ui/Badge'
import { Button } from '../../shared/ui/Button'
import { TextareaField, TextField } from '../../shared/ui/FormField'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { AnnouncementAudienceSummary } from './AnnouncementAudienceSummary'
import { AnnouncementImageEditor } from './AnnouncementImageEditor'
import { AnnouncementLinkBuilder } from './AnnouncementLinkBuilder'
import { AnnouncementPreview } from './AnnouncementPreview'
import { AnnouncementRestaurantField } from './AnnouncementRestaurantField'
import { announcementTarget, destinationRoles } from './announcementApi'
import { isAnnouncementInternalPath } from './announcementInternalPath'
import type { AnnouncementEditorProps } from './types/AnnouncementEditorProps'
import './announcement-editor.css'

export function AnnouncementEditor(p: AnnouncementEditorProps) {
  const { t } = useTranslation(), [view, setView] = useState<'edit' | 'preview' | 'review'>('edit'), [validate, setValidate] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null), { draft, language, existing } = p
  const text = draft.texts.find(item => item.language === language)!
  const complete = draft.texts.every(item => item.title.trim() && item.body.trim())
  const validLink = draft.destination !== 'InternalLink' || isAnnouncementInternalPath(draft.targetPath)
  const roles = (p.capabilities?.roleIds ?? []).filter(role => (destinationRoles[draft.destination] as readonly number[]).includes(role))
  const needsValidation = validate && (!complete || !draft.roleIds.length || !validLink || !p.restaurantValid)
  useEffect(() => { heading.current?.focus() }, [view])
  function prepare() {
    setValidate(true)
    if (!complete) {
      const missing = draft.texts.find(item => !item.title.trim() || !item.body.trim())!
      p.onLanguageChange(missing.language)
      queueMicrotask(() => document.querySelector<HTMLElement>(!missing.title.trim() ? '[data-announcement-title]' : '[data-announcement-body]')?.focus())
      return
    }
    if (!draft.roleIds.length || !validLink || !p.restaurantValid) return
    setView('review')
  }
  const preview = <AnnouncementPreview draft={draft} language={language} existing={existing} current={p.current} />
  const summary = <AnnouncementAudienceSummary restaurantId={draft.restaurantId} roleIds={draft.roleIds} />
  return <div className={`announcement-composer announcement-composer-${view}`}>
    {needsValidation ? <div role="alert" className="announcement-validation"><strong>{t('ui.announcementEditor.invalidFields')}</strong><ul>
      {draft.texts.filter(item => !item.title.trim() || !item.body.trim()).map(item => <li key={item.language}>{item.language.toUpperCase()}: {!item.title.trim() ? t('ui.announcementEditor.titleRequired') : t('ui.announcementEditor.bodyRequired')}</li>)}
      {!draft.roleIds.length ? <li>{t('ui.announcementEditor.rolesRequired')}</li> : null}{!validLink ? <li>{t('ui.announcementEditor.linkRequired')}</li> : null}
      {!p.restaurantValid ? <li>{t('ui.announcements.restaurantUnavailable', { id: draft.restaurantId })}</li> : null}
    </ul></div> : null}
    <div className="announcement-composer-grid">
      <form className="announcement-editor" onSubmit={p.onSave} aria-busy={p.busy}>
        <div className="announcement-admin-toolbar"><Badge tone={existing?.isPublished ? 'success' : 'neutral'}>{t(existing?.isPublished ? 'ui.announcements.published' : 'ui.announcements.draft')}</Badge>{existing ? <span>{t('ui.announcements.version', { version: existing.version })}</span> : null}</div>
        {existing?.isPublished ? <StatusMessage tone="info" autoHideMs={false}>{t('ui.announcements.unpublishFirst')}</StatusMessage> : null}
        {view === 'edit' ? <>
          <section className="announcement-editor-section"><h2 ref={heading} tabIndex={-1}><span>1</span>{t('ui.announcementEditor.content')}</h2>
            <div className="announcement-language-tabs" role="tablist" aria-label={t('ui.announcements.languages')}>{(['az', 'en', 'ru'] as const).map(value => { const translated = draft.texts.find(item => item.language === value)!; return <button type="button" role="tab" key={value} aria-label={value.toUpperCase()} aria-selected={language === value} onClick={() => p.onLanguageChange(value)}>{value.toUpperCase()}<small>{t(translated.title.trim() && translated.body.trim() ? 'ui.announcementEditor.filled' : 'ui.announcementEditor.empty')}</small></button> })}</div>
            <TextField label={t('ui.announcements.title')} data-announcement-title maxLength={p.capabilities?.maximumTitleLength ?? 120} value={text.title} disabled={p.disabled} error={validate && !text.title.trim() ? t('ui.announcementEditor.titleRequired') : undefined} hint={`${text.title.length}/${p.capabilities?.maximumTitleLength ?? 120}`} onChange={event => p.onDraftChange({ ...draft, texts: draft.texts.map(item => item.language === language ? { ...item, title: event.target.value } : item) })} />
            <TextareaField label={t('ui.announcements.body')} data-announcement-body maxLength={p.capabilities?.maximumBodyLength ?? 600} rows={5} value={text.body} disabled={p.disabled} error={validate && !text.body.trim() ? t('ui.announcementEditor.bodyRequired') : undefined} hint={`${text.body.length}/${p.capabilities?.maximumBodyLength ?? 600}`} onChange={event => p.onDraftChange({ ...draft, texts: draft.texts.map(item => item.language === language ? { ...item, body: event.target.value } : item) })} />
            <AnnouncementImageEditor imageFileId={draft.imageFileId} policy={p.capabilities?.image} disabled={p.disabled} current={p.current} onChange={imageFileId => p.onDraftChange({ ...draft, imageFileId })} onBusyChange={p.onUploadBusyChange} />
          </section>
          <section className="announcement-editor-section"><h2><span>2</span>{t('ui.announcementEditor.audience')}</h2>
            <AnnouncementRestaurantField key={p.editorKey} label={t('ui.announcementEditor.relatedRestaurant')} value={draft.restaurantId} disabled={p.disabled || draft.destination !== 'InternalLink'} current={p.current} onValidityChange={p.onRestaurantValidityChange} onChange={restaurantId => { p.onRestaurantValidityChange(restaurantId === null); p.onDraftChange({ ...draft, restaurantId }) }} />
            <fieldset className="announcement-audience" disabled={p.disabled}><legend>{t('ui.announcementEditor.whoSees')}</legend>{roles.map(role => <label key={role}><input type="checkbox" value={role} checked={draft.roleIds.includes(role)} onChange={event => p.onDraftChange({ ...draft, roleIds: event.target.checked ? [...draft.roleIds, role] : draft.roleIds.filter(id => id !== role) })} />{roleLabel(role)}</label>)}</fieldset>
            {summary}
          </section>
          <section className="announcement-editor-section"><h2><span>3</span>{t('ui.announcementEditor.publication')}</h2>
            <AnnouncementLinkBuilder key={p.editorKey} draft={draft} disabled={p.disabled} current={p.current} onChange={p.onDraftChange} />
            {p.pathError ? <p role="alert" className="announcement-field-error">{t('ui.announcements.invalidPath')}</p> : null}
            {p.capabilities?.maximumButtonLabelLength ? <TextField label={t('ui.announcementEditor.buttonText')} value={text.buttonLabel ?? ''} disabled={p.disabled} maxLength={p.capabilities.maximumButtonLabelLength} placeholder={t('ui.announcements.open')} onChange={event => p.onDraftChange({ ...draft, texts: draft.texts.map(item => item.language === language ? { ...item, buttonLabel: event.target.value || null } : item) })} /> : null}
            <details className="announcement-extra"><summary>{t('ui.announcementEditor.additionalSettings')}</summary><TextField label={t('ui.announcements.expiry')} type="datetime-local" value={p.expiry} disabled={p.disabled} onChange={event => p.onExpiryChange(event.target.value)} /></details>
          </section>
        </> : <section className="announcement-review"><h2 ref={heading} tabIndex={-1}>{t(view === 'review' ? 'ui.announcementEditor.reviewTitle' : 'ui.announcements.preview')}</h2>
          {preview}{view === 'review' ? <>{summary}<section className="announcement-review-texts"><h3>{t('ui.announcements.languages')}</h3>{draft.texts.map(item => <details key={item.language}><summary>{item.language.toUpperCase()} · {item.title}</summary><p>{item.body}</p><small>{item.buttonLabel || t('ui.announcements.open')}</small></details>)}<p>{t('ui.announcements.destination')}: <code>{announcementTarget(draft.destination, draft.roleIds[0], null, draft.targetPath)}</code></p>{p.expiry ? <p>{t('ui.announcements.expiry')}: {p.expiry} UTC</p> : null}</section></> : null}
        </section>}
        <div className="announcement-composer-actions">{!p.unconfirmed ? <p role="status">{t(p.uploading ? 'ui.announcementEditor.uploading' : p.busy ? 'ui.announcementEditor.saving' : p.unsaved || !existing ? 'ui.announcementEditor.unsaved' : existing.isPublished ? 'ui.announcements.published' : 'ui.announcementEditor.savedDraft')}</p> : null}
          {view !== 'edit' ? <Button type="button" variant="ghost" onClick={() => setView('edit')}><ArrowLeft size={18} />{t('ui.announcementEditor.backToEdit')}</Button> : null}
          {!existing?.isPublished ? <Button type="submit" disabled={p.disabled || !p.capabilities || !p.restaurantValid}><Save size={18} />{t('ui.announcements.saveDraft')}</Button> : null}
          {view === 'edit' ? <Button type="button" variant="secondary" disabled={p.busy} onClick={() => setView('preview')}><Eye size={18} />{t('ui.announcements.preview')}</Button> : null}
          {existing?.isPublished ? <Button type="button" variant="secondary" disabled={p.transitionBlocked} onClick={p.onPublish}><Undo2 size={18} />{t('ui.announcements.unpublish')}</Button> : view === 'review' ? <>
            {p.unsaved || !existing ? <span>{t('ui.announcements.saveBeforePublish')}</span> : null}<Button type="button" disabled={p.transitionBlocked || p.unsaved || !existing || !complete || !validLink} onClick={p.onPublish}><Send size={18} />{t('ui.announcements.publish')}</Button>
          </> : <Button type="button" disabled={p.transitionBlocked} onClick={prepare}>{t('ui.announcementEditor.prepare')}<ArrowRight size={18} /></Button>}
        </div>
      </form>
      {view === 'edit' ? <aside className="announcement-composer-aside"><h2><Eye size={18} />{t('ui.announcementEditor.previewHeading')}<small>{language.toUpperCase()}</small></h2>{preview}{summary}</aside> : null}
    </div>
  </div>
}
