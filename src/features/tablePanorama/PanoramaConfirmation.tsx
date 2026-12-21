import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

export function PanoramaConfirmation({ title, children, confirm, close }: { title: string; children: React.ReactNode; confirm: () => void; close: () => void }) {
  const { t } = useTranslation(), dialog = useRef<HTMLDialogElement>(null), id = useId()
  useEffect(() => { const opener = document.activeElement, node = dialog.current; node?.showModal(); return () => { node?.close(); if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true }) } }, [])
  return createPortal(<dialog ref={dialog} className="panorama-confirmation" aria-labelledby={id} onCancel={event => { event.preventDefault(); close() }}><h3 id={id}>{title}</h3><div>{children}</div><footer><button type="button" className="ui-button ui-button-secondary" onClick={close}>{t('ui.tablePanorama.cancel')}</button><button type="button" className="ui-button ui-button-primary" onClick={confirm}>{t('ui.tablePanorama.confirm')}</button></footer></dialog>, document.body)
}
