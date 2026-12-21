import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Minus, Plus, RotateCcw, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PanoramaLoadingState } from './PanoramaLoadingState'
import { PanoramaErrorState } from './PanoramaErrorState'
import { PanoramaLoadBoundary } from './PanoramaLoadBoundary'
import type { PanoramaViewTarget } from './types/PanoramaViewTarget'
import type { PanoramaViewHandle } from './types/PanoramaViewHandle'
import './table-panorama-viewer.css'

export function TablePanoramaDialog({ target, close }: { target: PanoramaViewTarget; close: () => void }) {
  const { t } = useTranslation(), id = useId(), dialog = useRef<HTMLDialogElement>(null)
  const [handle, setHandle] = useState<PanoramaViewHandle | null>(null), [attempt, setAttempt] = useState(0)
  const Canvas = useMemo(() => lazy(() => import('./PanoramaCanvas')), [attempt])
  useEffect(() => {
    const node = dialog.current
    if (!node) return
    const opener = document.activeElement, overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'; node.showModal()
    return () => { node.close(); document.body.style.overflow = overflow; if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true }) }
  }, [])
  const retry = () => { setHandle(null); setAttempt(value => value + 1) }
  const icon = { size: 17, strokeWidth: 1.8, 'aria-hidden': true as const }
  return createPortal(<dialog className="table-panorama-dialog" ref={dialog} aria-labelledby={`${id}-title`} aria-describedby={`${id}-context`} onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }}>
    <header className="panorama-heading"><div><h2 id={`${id}-title`}>{target.tableName}</h2><p id={`${id}-context`}>{target.restaurantName}</p></div><div>
      <button type="button" className="panorama-icon" disabled={!handle} onClick={() => handle?.reset()} aria-label={t('ui.tablePanorama.reset')} title={t('ui.tablePanorama.reset')}><RotateCcw {...icon} /></button>
      <button type="button" className="panorama-icon" onClick={close} aria-label={t('ui.tablePanorama.close')} title={t('ui.tablePanorama.close')}><X {...icon} /></button>
    </div></header>
    <PanoramaLoadBoundary key={attempt} fallback={<PanoramaErrorState retry={retry} close={close} />}><Suspense fallback={<div className="panorama-stage"><PanoramaLoadingState /></div>}><Canvas target={target} ready={setHandle} retry={retry} close={close} /></Suspense></PanoramaLoadBoundary>
    <footer className="panorama-toolbar">
      <div className="panorama-controls panorama-directions" role="group" aria-label={t('ui.tablePanorama.directionGroup')}>
        <button type="button" disabled={!handle} onClick={() => handle?.move(-25, 0)} aria-label={t('ui.tablePanorama.left')} title={t('ui.tablePanorama.left')}><ArrowLeft {...icon} /></button>
        <button type="button" disabled={!handle} onClick={() => handle?.move(25, 0)} aria-label={t('ui.tablePanorama.right')} title={t('ui.tablePanorama.right')}><ArrowRight {...icon} /></button>
        <span className="panorama-control-separator" aria-hidden="true" />
        <button type="button" disabled={!handle} onClick={() => handle?.move(0, 15)} aria-label={t('ui.tablePanorama.up')} title={t('ui.tablePanorama.up')}><ArrowUp {...icon} /></button>
        <button type="button" disabled={!handle} onClick={() => handle?.move(0, -15)} aria-label={t('ui.tablePanorama.down')} title={t('ui.tablePanorama.down')}><ArrowDown {...icon} /></button>
      </div>
      <div className="panorama-controls panorama-zoom" role="group" aria-label={t('ui.tablePanorama.zoomGroup')}>
        <button type="button" disabled={!handle} onClick={() => handle?.zoom(-1)} aria-label={t('ui.tablePanorama.zoomOut')} title={t('ui.tablePanorama.zoomOut')}><Minus {...icon} /></button>
        <button type="button" disabled={!handle} onClick={() => handle?.zoom(1)} aria-label={t('ui.tablePanorama.zoomIn')} title={t('ui.tablePanorama.zoomIn')}><Plus {...icon} /></button>
      </div>
    </footer>
  </dialog>, document.body)
}
