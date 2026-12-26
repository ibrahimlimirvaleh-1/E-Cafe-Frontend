import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { X } from 'lucide-react'
import type { ReportDetailDialogProps } from './types/ReportDetailDialogProps'

export function ReportDetailDialog({ title, onClose, children }: ReportDetailDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null), id = useId(), { t } = useTranslation()
  useEffect(() => {
    const element = dialog.current!, previous = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow
    element.showModal(); document.body.style.overflow = 'hidden'
    element.querySelector<HTMLButtonElement>('button')?.focus()
    return () => { element.close(); document.body.style.overflow = overflow; if (previous?.isConnected) previous.focus() }
  }, [])
  return createPortal(<dialog ref={dialog} className="report-detail-dialog role-dashboard" aria-labelledby={id} onCancel={event => { event.preventDefault(); onClose() }}>
    <header><h2 id={id}>{title}</h2><button type="button" onClick={onClose} aria-label={t('ui.common.close')} title={t('ui.common.close')}><X size={20} aria-hidden="true" /></button></header>
    <div className="report-detail-body">{children}</div>
  </dialog>, document.body)
}
