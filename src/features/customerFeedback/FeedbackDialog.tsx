import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { FeedbackDialogProps } from './types/FeedbackDialogProps'

export function FeedbackDialog({ title, description, children, onClose, returnFocus }: FeedbackDialogProps) {
  const { t } = useTranslation()
  const id = useId(), dialog = useRef<HTMLDialogElement>(null)
  const restore = useRef(returnFocus)
  restore.current = returnFocus
  useEffect(() => {
    const element = dialog.current!, previous = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    element.showModal()
    document.body.style.overflow = 'hidden'
    return () => {
      element.close()
      document.body.style.overflow = overflow
      if (restore.current) restore.current()
      else if (previous?.isConnected) previous.focus()
    }
  }, [])
  return createPortal(<dialog ref={dialog} className="feedback-dialog feedback" tabIndex={-1} aria-labelledby={`${id}-title`} aria-describedby={description ? `${id}-description` : undefined} onCancel={event => { event.preventDefault(); onClose() }} onKeyDown={event => {
    if (event.key !== 'Tab') return
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]')).filter(element => element.getClientRects().length > 0)
    const first = controls[0], last = controls.at(-1)
    if (!first) { event.preventDefault(); event.currentTarget.focus() }
    else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }}>
    <header className="feedback-dialog-header"><div><h2 id={`${id}-title`}>{title}</h2>{description ? <p id={`${id}-description`}>{description}</p> : null}</div><button type="button" className="feedback-icon" aria-label={t('ui.feedback.closeDialog')} onClick={onClose}><X size={20} aria-hidden="true" /></button></header>
    {children}
  </dialog>, document.body)
}
