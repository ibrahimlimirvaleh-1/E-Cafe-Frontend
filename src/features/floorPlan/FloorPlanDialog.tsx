import { useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, CalendarDays, Check, CircleHelp, List, Lock, Map, Users, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useNativeModal } from '../../shared/hooks/useNativeModal'
import { TablePanoramaEntry } from '../tablePanorama/TablePanoramaEntry'
import { FloorPlanImage } from './FloorPlanImage'
import type { FloorPlanBookingTable } from './FloorPlanBookingTable'
import type { FloorPlanDialogProps } from './FloorPlanDialogProps'

const statusIcons = { available: Check, unavailable: Lock, tooSmall: Users, unknown: CircleHelp }
const legend = ['available', 'unavailable', 'tooSmall'] as const

export function FloorPlanDialog({ context, dateTime, guests, points, tables, load, close, select, resolvePanorama }: FloorPlanDialogProps) {
  const { t } = useTranslation()
  const id = useId()
  const dialog = useNativeModal()
  const selectedMarker = useRef<HTMLButtonElement>(null)
  const request = useRef<AbortController | null>(null)
  const [selectedId, setSelectedId] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(false)
  const selected = selectedId ? tables?.get(selectedId) : undefined
  const panorama = selected ? resolvePanorama?.(selected) : null
  const SelectedStatusIcon = selected ? statusIcons[selected.status] : null
  const statusText = (status: FloorPlanBookingTable['status']) => t(`ui.floorPlan.${status}`)

  useLayoutEffect(() => () => request.current?.abort(), [])

  async function choose() {
    if (!select || !selected || selected.status !== 'available' || request.current) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setNotice(false)
    try {
      if (!await select(selected.id, controller.signal) && !controller.signal.aborted) setNotice(true)
    } catch {
      if (!controller.signal.aborted) setNotice(true)
    } finally {
      if (!controller.signal.aborted) setBusy(false)
      request.current = null
    }
  }

  return createPortal(<dialog className={`floor-plan-dialog${select ? ' floor-plan-dialog--booking' : ''}`} ref={dialog} aria-labelledby={`${id}-title`} aria-describedby={context ? `${id}-context` : undefined} onCancel={event => {
    if (event.target !== event.currentTarget) return
    event.preventDefault()
    close()
  }}>
    <header className="floor-plan-heading">
      <div className="floor-plan-title">
        {select ? <span className="floor-plan-title-icon"><Map size={20} aria-hidden="true" /></span> : null}
        <div>
          <h2 id={`${id}-title`}>{t('ui.floorPlan.title')}</h2>
          {context ? <p id={`${id}-context`}>{context}</p> : null}
        </div>
      </div>
      <button className="floor-plan-icon floor-plan-close" type="button" onClick={close} aria-label={t('ui.tablePanorama.close')}><X size={19} aria-hidden="true" /></button>
    </header>
    {dateTime || guests ? <div className="floor-plan-booking-context">
      {dateTime ? <span><CalendarDays size={15} aria-hidden="true" />{dateTime}</span> : null}
      {guests ? <span><Users size={15} aria-hidden="true" />{guests}</span> : null}
    </div> : null}
    <div className={`floor-plan-body${selected ? ' floor-plan-body--selected' : ''}`}>
      <div className="floor-plan-main">
        <FloorPlanImage load={load} toolbarStart={points?.length ? <ul className="floor-plan-legend">
          {legend.map(status => {
            const Icon = statusIcons[status]
            return <li key={status} data-status={status}><Icon size={13} aria-hidden="true" />{statusText(status)}</li>
          })}
        </ul> : null}>
          {points?.map(point => {
            const table = tables?.get(point.tableId)
            if (!table) return null
            const Icon = statusIcons[table.status]
            return <button
              key={point.tableId}
              ref={selectedId === table.id ? selectedMarker : undefined}
              className="floor-plan-marker"
              type="button"
              data-status={table.status}
              style={{ left: `${point.x * 100}%`, top: `${point.y * 100}%` }}
              aria-label={`${table.name} · ${statusText(table.status)}`}
              aria-pressed={selectedId === table.id}
              onClick={() => { if (!request.current) { setSelectedId(table.id); setNotice(false) } }}
            >{table.number}<Icon size={13} aria-hidden="true" /></button>
          })}
        </FloorPlanImage>
      </div>
      {selected && SelectedStatusIcon ? <section className="floor-plan-selection" aria-label={t('ui.floorPlan.selected')}>
        <div aria-live="polite">
          <span className="floor-plan-selection-label">{t('ui.floorPlan.selected')}</span>
          <div className="floor-plan-selection-title">
            <h3>{selected.name}</h3>
            <span className="floor-plan-status" data-status={selected.status}><SelectedStatusIcon size={13} aria-hidden="true" />{statusText(selected.status)}</span>
          </div>
          <p className="floor-plan-capacity"><Users size={14} aria-hidden="true" />{t('ui.floorPlan.capacity', { count: selected.capacity })}</p>
        </div>
        {notice ? <p role="alert">{t('ui.floorPlan.recheckFailed')}</p> : null}
        <div className="floor-plan-actions">
          {select && selected.status === 'available' ? <button className="ui-button ui-button-primary" type="button" disabled={busy} onClick={() => void choose()}><ArrowRight size={17} aria-hidden="true" />{t(busy ? 'ui.floorPlan.checking' : 'ui.floorPlan.choose')}</button> : null}
          {panorama ? <TablePanoramaEntry key={panorama.key} target={panorama} className="floor-plan-panorama-entry" label={t('ui.floorPlan.panoramaView')} focusFallback={selectedMarker} /> : null}
        </div>
      </section> : null}
    </div>
    <footer className="floor-plan-footer">
      <button className={`ui-button ${select ? 'ui-button-ghost' : 'ui-button-secondary'}`} type="button" onClick={close}>{select ? <List size={16} aria-hidden="true" /> : null}{t(select ? 'ui.floorPlan.backToList' : 'ui.tablePanorama.close')}</button>
    </footer>
  </dialog>, document.body)
}
