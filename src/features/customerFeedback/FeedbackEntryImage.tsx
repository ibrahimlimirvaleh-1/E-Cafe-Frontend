import { useEffect, useRef, useState } from 'react'
import { ImageOff, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { feedbackApi } from './feedbackApi'
import type { FeedbackEntry } from './types/FeedbackEntry'
import type { FeedbackScope } from './types/FeedbackScope'

export function FeedbackEntryImage({ scope, threadId, entry }: { scope: FeedbackScope; threadId: number; entry: FeedbackEntry }) {
  const { t } = useTranslation(), [attempt, setAttempt] = useState(0), [url, setUrl] = useState<string | null>(null), [failed, setFailed] = useState(false), owner = useRef(scope)
  owner.current = scope
  useEffect(() => {
    const controller = new AbortController(); let objectUrl: string | null = null
    setUrl(null); setFailed(false)
    void feedbackApi.image(owner.current, threadId, entry, controller.signal).then(blob => {
      if (controller.signal.aborted || !owner.current.current()) return
      objectUrl = URL.createObjectURL(blob); setUrl(objectUrl)
    }).catch(() => { if (!controller.signal.aborted && owner.current.current()) setFailed(true) })
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [scope.key, threadId, entry.id, entry.imageUrl, attempt])
  return <div className="feedback-entry-image">{url && !failed ? <a href={url} target="_blank" rel="noopener noreferrer" aria-label={t('ui.feedback.viewImage')}><img src={url} alt={t('ui.feedback.viewImage')} loading="lazy" onError={() => setFailed(true)} /></a> : failed ? <div role="status"><ImageOff size={20} aria-hidden="true" /><span>{t('ui.feedback.imageFailed')}</span><button type="button" className="feedback-link" onClick={() => setAttempt(value => value + 1)}><RefreshCw size={16} aria-hidden="true" />{t('ui.feedback.retry')}</button></div> : <p role="status">{t('ui.feedback.loading')}</p>}</div>
}
