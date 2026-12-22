import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export function CatalogFiltersDialog({ children, close }: { children: ReactNode; close: () => void }) {
  const { t } = useTranslation(), dialog = useRef<HTMLDialogElement>(null), id = useId()
  useEffect(() => {
    const node = dialog.current!, opener = document.activeElement, overflow = document.body.style.overflow
    const viewport = window.visualViewport
    const resize = () => {
      node.style.setProperty('--catalog-viewport-height', `${viewport?.height ?? window.innerHeight}px`)
      node.style.setProperty('--catalog-viewport-bottom', `${Math.max(0, window.innerHeight - (viewport?.height ?? window.innerHeight) - (viewport?.offsetTop ?? 0))}px`)
    }
    resize(); document.body.style.overflow = 'hidden'; node.showModal()
    viewport?.addEventListener('resize', resize); viewport?.addEventListener('scroll', resize)
    return () => { viewport?.removeEventListener('resize', resize); viewport?.removeEventListener('scroll', resize); node.close(); document.body.style.overflow = overflow; if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true }) }
  }, [])
  return createPortal(<dialog ref={dialog} className="catalog-filter-page catalog-filters-dialog" aria-labelledby={id} onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }}><header><h2 id={id}>{t('ui.catalogFilters.filters')}</h2><button type="button" aria-label={t('ui.catalogFilters.closeFilters')} onClick={close}><X size={20} aria-hidden="true" /></button></header>{children}</dialog>, document.body)
}
