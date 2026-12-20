import { useId, useRef, useState } from 'react'
import { ArrowLeft, Send } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FeedbackAttachment } from './FeedbackAttachment'
import { FeedbackRestaurantPicker } from './FeedbackRestaurantPicker'
import { FeedbackRecordPicker } from './FeedbackRecordPicker'
import { FeedbackOperationStatus } from './FeedbackOperationStatus'
import { feedbackApi } from './feedbackApi'
import type { FeedbackCreateDraft } from './types/FeedbackCreateDraft'
import type { FeedbackRuntime } from './types/FeedbackRuntime'
import { useEffect } from 'react'

export function FeedbackCreateForm({ runtime, destination, draft, onChange, onBack }: { runtime: FeedbackRuntime; destination: 'restaurant' | 'support'; draft: FeedbackCreateDraft; onChange: (draft: FeedbackCreateDraft) => void; onBack: () => void }) {
  const { t } = useTranslation(), id = useId(), { scope, caps, operation } = runtime
  const request = useRef<AbortController | null>(null), mounted = useRef(false), text = useRef<HTMLTextAreaElement>(null)
  const [uploading, setUploading] = useState(false), [error, setError] = useState<string | null>(null)
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; request.current?.abort() } }, [])
  const disabled = operation.locked || uploading || !caps?.canCreate || runtime.loading || runtime.error
  async function submit() {
    if (disabled || request.current || !scope.current() || !caps) return
    if (!draft.body.trim()) { setError('enterText'); text.current?.focus(); return }
    if (destination === 'restaurant' && !draft.restaurant) { setError('selectRestaurant'); return }
    if (draft.record && destination === 'restaurant' && draft.record.restaurantId !== draft.restaurant?.id) { setError('recordUnavailable'); return }
    const controller = new AbortController(); request.current = controller; setError(null)
    try {
      let imageFileId = draft.imageFileId
      if (draft.file && imageFileId === null) {
        if (!caps.image) { setError('imageUnavailable'); return }
        setUploading(true)
        imageFileId = await feedbackApi.upload(scope, draft.file, caps.image, controller.signal)
        if (!mounted.current || controller.signal.aborted || !scope.current()) return
        onChange({ ...draft, imageFileId })
      }
      if (!mounted.current || controller.signal.aborted || !scope.current()) return
      const requestId = crypto.randomUUID()
      operation.start({ requestId, kind: 'create', threadId: null, body: { requestId, destination, restaurantId: destination === 'restaurant' ? draft.restaurant!.id : null, body: draft.body.trim(), imageFileId, recordKind: draft.record?.kind ?? null, recordId: draft.record?.id ?? null } })
    } catch { if (mounted.current && !controller.signal.aborted && scope.current()) setError('imageFailed') }
    finally { if (mounted.current) setUploading(false); if (request.current === controller) request.current = null }
  }
  return <form className="feedback-form" onSubmit={event => { event.preventDefault(); void submit() }}>
    <div className="feedback-recipient"><strong>{t(`ui.feedback.${destination === 'restaurant' ? 'restaurant' : 'support'}`)}</strong><button type="button" className="feedback-link" disabled={operation.locked || uploading} onClick={onBack}><ArrowLeft size={16} aria-hidden="true" />{t('ui.feedback.changeRecipient')}</button></div>
    <p className="feedback-muted">{t(`ui.feedback.${destination === 'restaurant' ? 'restaurantPrivacy' : 'supportPrivacy'}`)}</p>
    {destination === 'restaurant' ? <FeedbackRestaurantPicker scope={scope} value={draft.restaurant} disabled={disabled} onChange={restaurant => onChange({ ...draft, restaurant, record: null })} /> : null}
    <div className="feedback-field"><label htmlFor={id}>{t('ui.feedback.requestText')}</label><textarea id={id} ref={text} rows={5} value={draft.body} disabled={disabled} required onChange={event => onChange({ ...draft, body: event.target.value })} /></div>
    <FeedbackRecordPicker key={`${destination}:${draft.restaurant?.id ?? ''}`} scope={scope} restaurantId={destination === 'restaurant' ? draft.restaurant?.id ?? null : null} value={draft.record} disabled={disabled || destination === 'restaurant' && !draft.restaurant} onChange={record => onChange({ ...draft, record })} />
    <FeedbackAttachment file={draft.file} policy={caps?.image ?? null} disabled={disabled} onChange={file => onChange({ ...draft, file, imageFileId: null })} />
    {!draft.file && draft.imageFileId ? <p className="feedback-muted">{t('ui.feedback.attachedImage')}</p> : null}
    {error ? <p role="alert">{t(`ui.feedback.${error}`)}</p> : null}{uploading ? <p role="status">{t('ui.feedback.uploading')}</p> : null}
    <FeedbackOperationStatus operation={operation} />
    <div className="feedback-submit"><small className="feedback-muted">{t('ui.feedback.sentImmutable')}</small><button className="ui-button ui-button-primary" type="submit" disabled={disabled}><Send size={18} aria-hidden="true" />{t(uploading || operation.busy ? 'ui.feedback.sending' : 'ui.feedback.sendRequest')}</button></div>
  </form>
}
