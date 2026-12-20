import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { AnnouncementDialogProps } from './types/AnnouncementDialogProps'

export function AnnouncementDialog({ id: dialogId, title, busy = false, onClose, children }: AnnouncementDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null), id = useId(), { t } = useTranslation()
  useEffect(() => {
    const element = dialog.current!, previous = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow
    element.showModal(); document.body.style.overflow = 'hidden'
    const focusTarget = element.querySelector<HTMLElement>('input,textarea') ?? element.querySelector<HTMLElement>('button')
    focusTarget?.focus()
    return () => { element.close(); document.body.style.overflow = overflow; if (previous?.isConnected) previous.focus() }
  }, [])
  return createPortal(<dialog id={dialogId} ref={dialog} className="announcement-dialog" aria-labelledby={id} aria-busy={busy} onCancel={event => { event.preventDefault(); if (!busy) onClose() }}>
    <header><h2 id={id}>{title}</h2><button type="button" aria-label={t('ui.common.close')} disabled={busy} onClick={onClose}><X size={20} aria-hidden="true" /></button></header>
    {children}
  </dialog>, document.body)
}
