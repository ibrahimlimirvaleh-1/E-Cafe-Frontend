import { Eye, ImagePlus, Save, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import type { CampaignDraft } from './CampaignDraft'
import type { CampaignFormRules } from './CampaignFormRules'
import { validateCampaignDraft } from './campaignDraftValidation'
import { RestaurantCampaignCard } from './RestaurantCampaignCard'

export function CampaignDraftForm({ initial, rules, busy, disabled = false, editing = false, hasStoredImage = false, onSave }: { initial: CampaignDraft; rules: CampaignFormRules; busy: boolean; disabled?: boolean; editing?: boolean; hasStoredImage?: boolean; onSave: (draft: CampaignDraft) => Promise<void> }) {
  const { t } = useTranslation()
  const tr = (key: string, options?: Record<string, unknown>) => t('ui.restaurantCampaigns.' + key, options)
  const [draft, setDraft] = useState(initial)
  const [invalid, setInvalid] = useState<'title' | 'description' | 'image' | null>(null)
  const [preview, setPreview] = useState(false)
  const [objectImage, setObjectImage] = useState<{ file: File; url: string } | null>(null)
  const title = useRef<HTMLInputElement>(null), description = useRef<HTMLTextAreaElement>(null), image = useRef<HTMLInputElement>(null)
  const locked = busy || disabled
  useEffect(() => { title.current?.focus() }, [])
  useEffect(() => {
    if (!draft.imageFile || draft.imageFile.size > rules.imageMaxBytes || !rules.imageMimeTypes.includes(draft.imageFile.type)) return
    const url = URL.createObjectURL(draft.imageFile)
    setObjectImage({ file: draft.imageFile, url })
    return () => URL.revokeObjectURL(url)
  }, [draft.imageFile, rules.imageMaxBytes, rules.imageMimeTypes.join(',')])
  const imageUrl = draft.imageFile ? objectImage?.file === draft.imageFile ? objectImage.url : null : draft.removeImage ? null : initial.imageUrl
  function validate() {
    const field = validateCampaignDraft(draft, rules)
    setInvalid(field)
    if (field) ({ title, description, image }[field]).current?.focus()
    return field === null
  }
  return <div className="campaign-editor-layout">
    <form className="campaign-editor-form" noValidate aria-busy={busy} onSubmit={event => { event.preventDefault(); if (!locked && validate()) void onSave({ ...draft, title: draft.title.trim(), description: draft.description.trim() }) }}>
      <label htmlFor="campaign-title">{tr('title')}</label>
      <input id="campaign-title" ref={title} value={draft.title} disabled={locked} aria-invalid={invalid === 'title'} aria-describedby={invalid === 'title' ? 'campaign-title-error' : undefined} onChange={event => { setDraft({ ...draft, title: event.target.value }); setInvalid(null) }} />
      {invalid === 'title' ? <p role="alert" id="campaign-title-error">{tr('titleInvalid', { count: rules.titleMaxLength })}</p> : null}
      <label htmlFor="campaign-description">{tr('description')}</label>
      <textarea id="campaign-description" ref={description} value={draft.description} disabled={locked} rows={7} aria-invalid={invalid === 'description'} aria-describedby={invalid === 'description' ? 'campaign-description-error' : undefined} onChange={event => { setDraft({ ...draft, description: event.target.value }); setInvalid(null) }} />
      {invalid === 'description' ? <p role="alert" id="campaign-description-error">{tr('descriptionInvalid', { count: rules.descriptionMaxLength })}</p> : null}
      <label htmlFor="campaign-image"><ImagePlus size={16} aria-hidden="true" />{tr('imageOptional')}</label>
      <input id="campaign-image" ref={image} type="file" accept={rules.imageMimeTypes.join(',')} disabled={locked} aria-invalid={invalid === 'image'} aria-describedby={invalid === 'image' ? 'campaign-image-help campaign-image-error' : 'campaign-image-help'} onChange={event => { setDraft({ ...draft, imageFile: event.target.files?.[0] ?? null, removeImage: false }); setInvalid(null) }} />
      <small id="campaign-image-help">{tr('imageHint', { size: rules.imageMaxBytes / 1024 / 1024 })}</small>
      {invalid === 'image' ? <p role="alert" id="campaign-image-error">{tr('imageInvalid')}</p> : null}
      {draft.imageFile || !draft.removeImage && (hasStoredImage || draft.imageUrl) ? <Button type="button" variant="ghost" disabled={locked} onClick={() => { setDraft({ ...draft, imageFile: null, imageUrl: null, removeImage: true }); if (image.current) image.current.value = ''; setInvalid(null) }}><X size={16} aria-hidden="true" />{tr('removeImage')}</Button> : null}
      <div className="campaign-editor-actions"><Button type="button" variant="secondary" disabled={locked} onClick={() => { if (validate()) setPreview(true) }}><Eye size={17} aria-hidden="true" />{tr('preview')}</Button><Button type="submit" disabled={locked}><Save size={17} aria-hidden="true" />{tr(busy ? 'saving' : editing ? 'saveChanges' : 'saveDraft')}</Button></div>
    </form>
    <section className="campaign-editor-preview" aria-label={tr('preview')}>
      <h2>{tr('preview')}</h2>
      {preview ? <RestaurantCampaignCard content={{ title: draft.title.trim(), description: draft.description.trim(), imageUrl }} /> : <p>{tr('previewEmpty')}</p>}
    </section>
  </div>
}
