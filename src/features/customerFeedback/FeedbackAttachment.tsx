import { ImagePlus, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { validFeedbackImage } from './feedbackImagePolicy'
import type { FeedbackAttachmentProps } from './types/FeedbackAttachmentProps'

export function FeedbackAttachment({ file, onChange, policy, disabled }: FeedbackAttachmentProps) {
  const { t } = useTranslation(), id = useId(), input = useRef<HTMLInputElement>(null)
  const [failed, setFailed] = useState(false), [preview, setPreview] = useState<{ file: File; url: string } | null>(null)
  useEffect(() => {
    if (!file) return
    const url = URL.createObjectURL(file)
    setPreview({ file, url })
    return () => URL.revokeObjectURL(url)
  }, [file])
  return <div className="feedback-attachment">
    <input id={id} ref={input} type="file" hidden disabled={disabled || !policy} accept={policy?.contentTypes.join(',')} onChange={event => {
      const chosen = event.target.files?.[0]; event.target.value = ''
      if (!chosen || disabled || !policy) return
      if (!validFeedbackImage(chosen, policy)) { setFailed(true); return }
      setFailed(false); onChange(chosen)
    }} />
    <button type="button" className="feedback-link" disabled={disabled || !policy} onClick={() => input.current?.click()}><ImagePlus size={18} aria-hidden="true" />{t('ui.feedback.addImage')}</button>
    {file ? <div className="feedback-attachment-preview">{preview?.file === file ? <img src={preview.url} alt={t('ui.feedback.viewImage')} /> : null}<span>{file.name}</span><button type="button" className="feedback-icon" disabled={disabled} aria-label={t('ui.feedback.removeUnsentImage')} onClick={() => { setFailed(false); onChange(null) }}><X size={18} aria-hidden="true" /></button></div> : null}
    {failed ? <p role="alert">{t('ui.feedback.imageInvalid', { size: policy?.maximumBytes })}</p> : null}
    {!policy ? <p className="feedback-muted">{t('ui.feedback.imageUnavailable')}</p> : null}
  </div>
}
