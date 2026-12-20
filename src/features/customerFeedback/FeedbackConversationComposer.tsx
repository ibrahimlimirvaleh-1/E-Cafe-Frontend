import { useEffect, useId, useRef, useState } from 'react'
import { CheckCheck, Send, Undo2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FeedbackAttachment } from './FeedbackAttachment'
import { feedbackApi } from './feedbackApi'
import type { FeedbackRuntime } from './types/FeedbackRuntime'
import type { FeedbackThread } from './types/FeedbackThread'
import type { FeedbackMessageDraft } from './types/FeedbackMessageDraft'

export function FeedbackConversationComposer({ runtime, thread, available, draft, onChange }: { runtime: FeedbackRuntime; thread: FeedbackThread; available: boolean; draft: FeedbackMessageDraft; onChange: (draft: FeedbackMessageDraft) => void }) {
  const { t } = useTranslation(), id = useId(), text = useRef<HTMLTextAreaElement>(null), request = useRef<AbortController | null>(null), live = useRef(false)
  const [mode, setMode] = useState<'message' | 'resolve' | 'reopen'>(thread.status === 'resolved' ? 'reopen' : 'message')
  const [error, setError] = useState<string | null>(null), [uploading, setUploading] = useState(false)
  useEffect(() => { live.current = true; return () => { live.current = false; request.current?.abort() } }, [])
  const { scope, caps, operation } = runtime
  const actual = thread.status === 'resolved' ? 'reopen' : mode === 'reopen' ? 'message' : mode
  const permitted = actual === 'message' ? thread.capabilities.canReply : actual === 'resolve' ? thread.capabilities.canResolve : thread.capabilities.canReopen
  const disabled = !available || !permitted || !caps || runtime.loading || runtime.error || operation.locked || uploading
  const handled = useRef<string | null>(null)
  useEffect(() => {
    if (operation.last?.threadId === thread.id && handled.current !== operation.last.requestId) { handled.current = operation.last.requestId; onChange({ body: '', reason: '', file: null, imageFileId: null }); setMode('message') }
  }, [operation.last, thread.id, onChange])
  async function submit() {
    if (disabled || request.current || !scope.current() || !caps) return
    const body = (actual === 'message' ? draft.body : draft.reason).trim()
    if (!body) { setError(actual === 'message' ? 'enterText' : actual === 'resolve' ? 'enterResolution' : 'enterReason'); text.current?.focus(); return }
    const controller = new AbortController(); request.current = controller; setError(null)
    try {
      let imageFileId = draft.imageFileId
      if (actual === 'message' && draft.file && imageFileId === null) {
        if (!caps.image) { setError('imageUnavailable'); return }
        setUploading(true); imageFileId = await feedbackApi.upload(scope, draft.file, caps.image, controller.signal)
        if (!live.current || controller.signal.aborted || !scope.current()) return
        onChange({ ...draft, imageFileId })
      }
      if (!live.current || controller.signal.aborted || !scope.current()) return
      const requestId = crypto.randomUUID()
      if (actual === 'message') operation.start({ requestId, kind: 'message', threadId: thread.id, body: { requestId, expectedVersion: thread.version, body, imageFileId } })
      else operation.start({ requestId, kind: actual, threadId: thread.id, body: { requestId, expectedVersion: thread.version, reason: body } })
    } catch { if (live.current && !controller.signal.aborted && scope.current()) setError('imageFailed') }
    finally { if (live.current) setUploading(false); if (request.current === controller) request.current = null }
  }
  if (scope.audience === 'oversight' || !thread.capabilities.canReply && !thread.capabilities.canResolve && !thread.capabilities.canReopen) return null
  return <form className="feedback-conversation-form" onSubmit={event => { event.preventDefault(); void submit() }}>
    {thread.capabilities.canResolve ? <div className="feedback-compose-modes" role="group" aria-label={t('ui.feedback.reply')}><button type="button" className="feedback-link" aria-pressed={actual === 'message'} disabled={uploading || operation.locked || !available} onClick={() => setMode('message')}>{t('ui.feedback.reply')}</button><button type="button" className="feedback-link" aria-pressed={actual === 'resolve'} disabled={uploading || operation.locked || !available} onClick={() => setMode('resolve')}><CheckCheck size={16} aria-hidden="true" />{t('ui.feedback.resolve')}</button></div> : null}
    <div className="feedback-field"><label htmlFor={id}>{t(`ui.feedback.${actual === 'message' ? scope.audience === 'customer' ? 'additionalMessage' : 'reply' : actual === 'resolve' ? 'resolution' : 'reopenReason'}`)}</label><textarea id={id} ref={text} rows={3} value={actual === 'message' ? draft.body : draft.reason} disabled={disabled} required onChange={event => { if (actual === 'message') onChange({ ...draft, body: event.target.value }); else onChange({ ...draft, reason: event.target.value }) }} /></div>
    {actual === 'message' ? <FeedbackAttachment file={draft.file} policy={caps?.image ?? null} disabled={disabled} onChange={file => onChange({ ...draft, file, imageFileId: null })} /> : null}
    {error ? <p role="alert">{t(`ui.feedback.${error}`)}</p> : null}{uploading ? <p role="status">{t('ui.feedback.uploading')}</p> : null}
    <div className="feedback-submit"><small className="feedback-muted">{t('ui.feedback.sentImmutable')}</small><button type="submit" className="ui-button ui-button-primary" disabled={disabled}>{actual === 'reopen' ? <Undo2 size={18} aria-hidden="true" /> : <Send size={18} aria-hidden="true" />}{t(`ui.feedback.${actual === 'message' ? 'send' : actual === 'resolve' ? 'resolveAndClose' : 'sendReason'}`)}</button></div>
  </form>
}
