import { Eye, ImagePlus, Save, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import type { CampaignDraft } from './CampaignDraft'
import type { CampaignFormRules } from './CampaignFormRules'
import type { CampaignDraftIssue } from './CampaignDraftIssue'
import type { Language } from '../../shared/i18n/language'
import { validateCampaignDraft } from './campaignDraftValidation'
import { RestaurantCampaignCard } from './RestaurantCampaignCard'
import { CampaignLanguageTabs } from './CampaignLanguageTabs'
import { campaignPreviewText } from './campaignTranslations'

export function CampaignDraftForm({ initial, rules, busy, disabled = false, editing = false, hasStoredImage = false, onSave }: { initial: CampaignDraft; rules: CampaignFormRules; busy: boolean; disabled?: boolean; editing?: boolean; hasStoredImage?: boolean; onSave: (draft: CampaignDraft) => Promise<void> }) {
  const { t } = useTranslation()
  const tr = (key: string, options?: Record<string, unknown>) => t('ui.restaurantCampaigns.' + key, options)
  const [draft, setDraft] = useState(initial)
  const [invalid, setInvalid] = useState<CampaignDraftIssue | null>(null)
  const [language, setLanguage] = useState<Language>('az')
  const [preview, setPreview] = useState(false)
  const [objectImage, setObjectImage] = useState<{ file: File; url: string } | null>(null)
  const title = useRef<HTMLInputElement>(null), description = useRef<HTMLTextAreaElement>(null), image = useRef<HTMLInputElement>(null)
  const locked = busy || disabled
  useEffect(() => { title.current?.focus() }, [])
  useEffect(() => { if (invalid) ({ title, description, image }[invalid.field]).current?.focus() }, [invalid])
  useEffect(() => {
    if (!draft.imageFile || draft.imageFile.size > rules.imageMaxBytes || !rules.imageMimeTypes.includes(draft.imageFile.type)) return
    const url = URL.createObjectURL(draft.imageFile)
    setObjectImage({ file: draft.imageFile, url })
    return () => URL.revokeObjectURL(url)
  }, [draft.imageFile, rules.imageMaxBytes, rules.imageMimeTypes.join(',')])
  const imageUrl = draft.imageFile ? objectImage?.file === draft.imageFile ? objectImage.url : null : draft.removeImage ? null : initial.imageUrl
  function validate() {
    const issue = validateCampaignDraft(draft, rules)
    setInvalid(issue)
    if (issue?.language) setLanguage(issue.language)
    return issue === null
  }
  const text = language === 'az' ? { title: draft.title, body: draft.description } : draft.translations?.find(row => row.languageCode === language)
  const titleInvalid = invalid?.field === 'title' && invalid.language === language
  const descriptionInvalid = invalid?.field === 'description' && invalid.language === language
  function updateText(field: 'title' | 'body', value: string) {
    if (language === 'az') setDraft({ ...draft, [field === 'title' ? 'title' : 'description']: value })
    else setDraft({ ...draft, translations: [...(draft.translations ?? []).filter(row => row.languageCode !== language), { languageCode: language, title: text?.title ?? null, body: text?.body ?? null, [field]: value }] })
    setInvalid(null)
  }
  const previewText = campaignPreviewText(draft.title, draft.description, draft.translations, language)
  return <div className="campaign-editor-layout">
    <form className="campaign-editor-form" noValidate aria-busy={busy} onSubmit={event => { event.preventDefault(); if (!locked && validate()) void onSave({ ...draft, title: draft.title.trim(), description: draft.description.trim() }) }}>
      <CampaignLanguageTabs language={language} languages={rules.translationLanguages} disabled={locked} onChange={setLanguage}>
      {language !== 'az' ? <small className="campaign-translation-hint">{tr('optionalTranslation')}</small> : null}
      <label htmlFor="campaign-title">{tr('title')}</label>
      <input id="campaign-title" ref={title} lang={language} value={text?.title ?? ''} placeholder={language !== 'az' ? draft.title : undefined} disabled={locked} aria-invalid={titleInvalid} aria-describedby={titleInvalid ? 'campaign-title-error' : undefined} onChange={event => updateText('title', event.target.value)} />
      {titleInvalid ? <p role="alert" id="campaign-title-error">{tr(language === 'az' ? 'titleInvalid' : 'translationInvalid', { count: rules.titleMaxLength })}</p> : null}
      <label htmlFor="campaign-description">{tr('description')}</label>
      <textarea id="campaign-description" ref={description} lang={language} value={text?.body ?? ''} placeholder={language !== 'az' ? draft.description : undefined} disabled={locked} rows={7} aria-invalid={descriptionInvalid} aria-describedby={descriptionInvalid ? 'campaign-description-error' : undefined} onChange={event => updateText('body', event.target.value)} />
      {descriptionInvalid ? <p role="alert" id="campaign-description-error">{tr(language === 'az' ? 'descriptionInvalid' : 'translationInvalid', { count: rules.descriptionMaxLength })}</p> : null}
      </CampaignLanguageTabs>
      <label htmlFor="campaign-image"><ImagePlus size={16} aria-hidden="true" />{tr('imageOptional')}</label>
      <input id="campaign-image" ref={image} type="file" accept={rules.imageMimeTypes.join(',')} disabled={locked} aria-invalid={invalid?.field === 'image'} aria-describedby={invalid?.field === 'image' ? 'campaign-image-help campaign-image-error' : 'campaign-image-help'} onChange={event => { setDraft({ ...draft, imageFile: event.target.files?.[0] ?? null, removeImage: false }); setInvalid(null) }} />
      <small id="campaign-image-help">{tr('imageHint', { size: rules.imageMaxBytes / 1024 / 1024 })}</small>
      {invalid?.field === 'image' ? <p role="alert" id="campaign-image-error">{tr('imageInvalid')}</p> : null}
      {draft.imageFile || !draft.removeImage && (hasStoredImage || draft.imageUrl) ? <Button type="button" variant="ghost" disabled={locked} onClick={() => { setDraft({ ...draft, imageFile: null, imageUrl: null, removeImage: true }); if (image.current) image.current.value = ''; setInvalid(null) }}><X size={16} aria-hidden="true" />{tr('removeImage')}</Button> : null}
      <div className="campaign-editor-actions"><Button type="button" variant="secondary" disabled={locked} onClick={() => { if (validate()) setPreview(true) }}><Eye size={17} aria-hidden="true" />{tr('preview')}</Button><Button type="submit" disabled={locked}><Save size={17} aria-hidden="true" />{tr(busy ? 'saving' : editing ? 'saveChanges' : 'saveDraft')}</Button></div>
    </form>
    <section className="campaign-editor-preview" aria-label={tr('preview')}>
      <h2>{tr('preview')} <span className="campaign-preview-language">{language.toUpperCase()}</span></h2>
      {preview ? <RestaurantCampaignCard content={{ ...previewText, imageUrl }} /> : <p>{tr('previewEmpty')}</p>}
    </section>
  </div>
}
