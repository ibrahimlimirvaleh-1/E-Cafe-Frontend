import { useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, Check, Lock, Users, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FloorPlanImage } from './FloorPlanImage'
import { useFloorPlanModal } from './useFloorPlanModal'
import type { FloorPlanBookingTable } from './FloorPlanBookingTable'
import type { FloorPlanDialogProps } from './FloorPlanDialogProps'

const statusIcons = { available: Check, unavailable: Lock, tooSmall: Users, unknown: Lock }
const legend = ['available', 'tooSmall', 'unavailable'] as const

export function FloorPlanDialog({ context, points, tables, load, close, select }: FloorPlanDialogProps) {
  const { t } = useTranslation()
  const id = useId()
  const dialog = useFloorPlanModal()
  const request = useRef<AbortController | null>(null)
  const [selectedId, setSelectedId] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(false)
  const selected = selectedId ? tables?.get(selectedId) : undefined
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

  return createPortal(<dialog className="floor-plan-dialog" ref={dialog} aria-labelledby={`${id}-title`} aria-describedby={context ? `${id}-context` : undefined} onCancel={event => { event.preventDefault(); close() }}>
    <header className="floor-plan-heading">
      <div>
        <h2 id={`${id}-title`}>{t('ui.floorPlan.title')}</h2>
        {context ? <p id={`${id}-context`}>{context}</p> : null}
      </div>
      <button className="floor-plan-icon floor-plan-close" type="button" onClick={close} aria-label={t('ui.tablePanorama.close')}><X size={19} aria-hidden="true" /></button>
    </header>
    <div className="floor-plan-body">
      <FloorPlanImage load={load}>
        {points?.map(point => {
          const table = tables?.get(point.tableId)
          if (!table) return null
          const Icon = statusIcons[table.status]
          return <button
            key={point.tableId}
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
      {points?.length ? <ul className="floor-plan-legend">
        {legend.map(status => {
          const Icon = statusIcons[status]
          return <li key={status} data-status={status}><Icon size={13} aria-hidden="true" />{statusText(status)}</li>
        })}
      </ul> : null}
      {selected ? <section className="floor-plan-selection" aria-label={t('ui.floorPlan.selected')}>
        <div aria-live="polite">
          <h3>{selected.name}</h3>
          <p>{t('ui.floorPlan.capacity', { count: selected.capacity })} · {statusText(selected.status)}</p>
        </div>
        {notice ? <p role="alert">{t('ui.floorPlan.recheckFailed')}</p> : null}
        {select && selected.status === 'available' ? <button className="ui-button ui-button-primary" type="button" disabled={busy} onClick={() => void choose()}><ArrowRight size={17} aria-hidden="true" />{t(busy ? 'ui.floorPlan.checking' : 'ui.floorPlan.choose')}</button> : null}
      </section> : null}
    </div>
    <footer className="floor-plan-footer">
      <button className="ui-button ui-button-secondary" type="button" onClick={close}>{t(select ? 'ui.floorPlan.backToList' : 'ui.tablePanorama.close')}</button>
    </footer>
  </dialog>, document.body)
}
