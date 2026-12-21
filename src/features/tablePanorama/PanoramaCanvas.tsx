import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { waitForRequest } from '../../shared/api/requestDeadline'
import { loadPanoramaLibrary } from './loadPanoramaLibrary'
import { PanoramaLoadingState } from './PanoramaLoadingState'
import { PanoramaErrorState } from './PanoramaErrorState'
import type { PanoramaViewTarget } from './types/PanoramaViewTarget'
import type { PanoramaViewHandle } from './types/PanoramaViewHandle'
import type { PannellumViewer } from './types/PannellumViewer'

export default function PanoramaCanvas({ target, ready, retry, close }: { target: PanoramaViewTarget; ready: (handle: PanoramaViewHandle | null) => void; retry: () => void; close: () => void }) {
  const { t } = useTranslation(), host = useRef<HTMLDivElement>(null), handle = useRef<PanoramaViewHandle | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  useEffect(() => {
    const container = host.current
    if (!container) return
    const controller = new AbortController()
    let viewer: PannellumViewer | null = null, objectUrl: string | null = null
    const current = () => !controller.signal.aborted && target.current()
    const dispose = () => { handle.current = null; viewer?.destroy(); viewer = null; if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = null } }
    const fail = () => { if (!current()) return; dispose(); ready(null); setState('error'); controller.abort() }
    const animation = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? false : 160
    async function start() {
      try {
        const [library, blob] = await Promise.all([waitForRequest(loadPanoramaLibrary(), controller.signal), target.load(controller.signal)])
        if (!current()) return
        if (!blob.size || !['image/jpeg', 'image/png', 'image/webp'].includes(blob.type)) throw Error('Panorama image unavailable')
        objectUrl = URL.createObjectURL(blob)
        viewer = library.viewer(container!, { type: 'equirectangular', panorama: objectUrl, autoLoad: true, autoRotate: 0, showControls: false,
          showFullscreenCtrl: false, showZoomCtrl: false, mouseZoom: false, keyboardZoom: false, disableKeyboardCtrl: true,
          orientationOnByDefault: false, ignoreGPanoXMP: true, hfov: 88, minHfov: 55, maxHfov: 115,
          strings: { loadingLabel: '', noPanoramaError: '', genericWebGLError: '', webglError: '' } })
        viewer.on('load', () => {
          if (!current() || !viewer) return
          const controls: PanoramaViewHandle = {
            move(yaw, pitch) { if (!current() || !viewer) return; if (yaw) viewer.setYaw(viewer.getYaw() + yaw, animation()); if (pitch) viewer.setPitch(viewer.getPitch() + pitch, animation()) },
            zoom(direction) { if (current() && viewer) viewer.setHfov(Math.min(115, Math.max(55, viewer.getHfov() - direction * 10)), animation()) },
            reset() { if (current()) viewer?.lookAt(0, 0, 88, animation()) },
          }
          handle.current = controls; setState('ready'); ready(controls)
        })
        viewer.on('error', fail)
      } catch { fail() }
    }
    void start()
    const observer = new ResizeObserver(() => { if (current()) viewer?.resize() }); observer.observe(container)
    return () => { controller.abort(); observer.disconnect(); dispose(); container.replaceChildren() }
  }, [target.key])
  return <div className="panorama-stage" aria-busy={state === 'loading'}>
    <div className="panorama-renderer" ref={host} tabIndex={state === 'ready' ? 0 : -1} role="group" aria-label={t('ui.tablePanorama.feature')} aria-hidden={state !== 'ready'} onKeyDown={event => {
      if (!handle.current || event.ctrlKey || event.metaKey || event.altKey) return
      const directions: Record<string, [number, number]> = { ArrowLeft: [-25, 0], ArrowRight: [25, 0], ArrowUp: [0, 15], ArrowDown: [0, -15] }
      if (directions[event.key]) { event.preventDefault(); handle.current.move(...directions[event.key]) }
      else if (['+', '=', '-', '0'].includes(event.key)) { event.preventDefault(); if (event.key === '0') handle.current.reset(); else handle.current.zoom(event.key === '-' ? -1 : 1) }
    }} />
    {state === 'loading' ? <PanoramaLoadingState /> : state === 'error' ? <PanoramaErrorState retry={retry} close={close} /> : null}
  </div>
}
