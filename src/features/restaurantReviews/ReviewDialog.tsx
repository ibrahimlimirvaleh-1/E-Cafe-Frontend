import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export function ReviewDialog({ title, context, busy, onClose, children, compact = false, returnFocus, fallbackFocus }: { title: string; context: string; busy: boolean; onClose: () => void; children: ReactNode; compact?: boolean; returnFocus?: () => void; fallbackFocus?: () => void }) {
  const { t } = useTranslation(), id = useId(), dialog = useRef<HTMLDialogElement>(null)
  const focus = useRef({ returnFocus, fallbackFocus })
  focus.current = { returnFocus, fallbackFocus }
  useEffect(() => {
    const element = dialog.current!, previous = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow
    element.showModal(); document.body.style.overflow = 'hidden'
    const initialFocus = element.querySelector<HTMLElement>('input[type=radio]:checked') ??
      element.querySelector<HTMLElement>('input[type=range],input[type=radio],textarea')
    initialFocus?.focus()
    return () => {
      element.close()
      document.body.style.overflow = overflow
      if (focus.current.returnFocus) { focus.current.returnFocus(); return }
      if (previous?.isConnected) previous.focus()
      if (previous === document.body || document.activeElement !== previous) focus.current.fallbackFocus?.()
    }
  }, [])
  useEffect(() => { if (busy) dialog.current?.focus() }, [busy])
  return createPortal(<dialog ref={dialog} tabIndex={-1} className={`restaurant-reviews review-dialog${compact ? ' review-dialog-compact' : ''}`} aria-labelledby={`${id}-title`} aria-describedby={`${id}-context`} onCancel={event => { event.preventDefault(); if (!busy) onClose() }} onKeyDown={event => {
    if (event.key !== 'Tab') return
    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]')).filter(element => element.getClientRects().length > 0)
    const first = controls[0], last = controls.at(-1)
    if (!first) { event.preventDefault(); event.currentTarget.focus() }
    else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }}>
    <header className="review-dialog-heading"><div><h3 id={`${id}-title`}>{title}</h3><p id={`${id}-context`}>{context}</p></div><button type="button" className="review-dialog-close" aria-label={t('ui.common.close')} disabled={busy} onClick={onClose}><X size={20} aria-hidden="true" /></button></header>
    {children}
  </dialog>, document.body)
}
