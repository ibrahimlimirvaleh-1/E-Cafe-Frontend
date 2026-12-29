import { useEffect, useRef, useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { FloorPlanImageProps } from './FloorPlanImageProps'
import './floor-plan.css'

const maxZoom = 300
const zoomStep = 50

export function FloorPlanImage({ load, children, place, toolbarStart }: FloorPlanImageProps) {
  const { t } = useTranslation()
  const [url, setUrl] = useState('')
  const [failed, setFailed] = useState(false)
  const [decoded, setDecoded] = useState(false)
  const [retry, setRetry] = useState(0)
  const [zoom, setZoom] = useState(100)
  const latestLoad = useRef(load)
  latestLoad.current = load

  useEffect(() => {
    const controller = new AbortController()
    let objectUrl: string | undefined
    setUrl('')
    setFailed(false)
    setDecoded(false)
    void Promise.resolve().then(() => latestLoad.current(controller.signal)).then(blob => {
      if (!controller.signal.aborted) {
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      }
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => {
      controller.abort()
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [retry])

  return <>
    <div className="floor-plan-viewport" tabIndex={decoded && !failed ? 0 : undefined} role="region" aria-label={t('ui.floorPlan.title')} aria-busy={!failed && !decoded}>
      {failed ? <div className="floor-plan-message" role="alert">
        <p>{t('ui.floorPlan.loadFailed')}</p>
        <button className="ui-button ui-button-secondary" type="button" onClick={() => setRetry(n => n + 1)}>{t('ui.tablePanorama.retry')}</button>
      </div> : <>
        {!decoded ? <p className="floor-plan-message" role="status">{t('ui.floorPlan.loading')}</p> : null}
        {url ? <div className="floor-plan-image-frame" style={{ width: `${zoom}%` }} hidden={!decoded}>
          <div className="floor-plan-image-map" onClick={place ? event => {
            if (event.target !== event.currentTarget.firstElementChild) return
            const bounds = event.currentTarget.getBoundingClientRect()
            if (!bounds.width || !bounds.height) return
            place((event.clientX - bounds.left) / bounds.width, (event.clientY - bounds.top) / bounds.height)
          } : undefined}>
            <img src={url} alt={t('ui.floorPlan.title')} draggable={false} onLoad={() => setDecoded(true)} onError={() => setFailed(true)} />
            {children}
          </div>
        </div> : null}
      </>}
    </div>
    <div className="floor-plan-tools">
      {toolbarStart}
      <div className="floor-plan-zoom" role="group" aria-label={t('ui.tablePanorama.zoomGroup')}>
        <button type="button" className="floor-plan-icon" aria-label={t('ui.tablePanorama.zoomOut')} disabled={!decoded || failed || zoom === 100} onClick={() => setZoom(n => n - zoomStep)}><Minus size={17} aria-hidden="true" /></button>
        <output>{zoom}%</output>
        <button type="button" className="floor-plan-icon" aria-label={t('ui.tablePanorama.zoomIn')} disabled={!decoded || failed || zoom === maxZoom} onClick={() => setZoom(n => n + zoomStep)}><Plus size={17} aria-hidden="true" /></button>
      </div>
    </div>
  </>
}
