import { useId, useState } from 'react'
import { MapPin, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FloorPlanImage } from './FloorPlanImage'
import type { FloorPlanMarkerEditorProps } from './FloorPlanMarkerEditorProps'

const percent = (value: number) => String(Number((value * 100).toFixed(4)))
const normalized = (value: string) => /^\d{1,3}(?:\.\d{0,4})?$/.test(value.trim()) ? Number((Number(value) / 100).toFixed(6)) : NaN

export function FloorPlanMarkerEditor({ load, points, tables, onChange, disabled = false }: FloorPlanMarkerEditorProps) {
  const { t } = useTranslation()
  const id = useId()
  const [tableId, setTableId] = useState('')
  const [draftX, setDraftX] = useState('')
  const [draftY, setDraftY] = useState('')
  const hasTable = tables.some(table => table.id === tableId)
  const existing = points.find(point => point.tableId === tableId)
  const x = normalized(draftX)
  const y = normalized(draftY)
  const canApply = !disabled && hasTable && x >= 0 && x <= 1 && y >= 0 && y <= 1

  function select(id: string) {
    setTableId(id)
    const point = points.find(item => item.tableId === id)
    setDraftX(point ? percent(point.x) : '50')
    setDraftY(point ? percent(point.y) : '50')
  }

  return <div className="floor-plan-editor">
    <div className="floor-plan-editor-fields">
      <label htmlFor={`${id}-table`}>{t('ui.floorPlan.markerTable')}
        <select id={`${id}-table`} disabled={disabled} value={hasTable ? tableId : ''} onChange={event => select(event.target.value)}>
          <option value="">—</option>
          {tables.map(table => <option key={table.id} value={table.id}>{table.label}</option>)}
        </select>
      </label>
      <label htmlFor={`${id}-x`}>{t('ui.floorPlan.markerX')}
        <input id={`${id}-x`} type="number" min="0" max="100" step="0.0001" disabled={disabled || !hasTable} value={draftX} onChange={event => setDraftX(event.target.value)} />
      </label>
      <label htmlFor={`${id}-y`}>{t('ui.floorPlan.markerY')}
        <input id={`${id}-y`} type="number" min="0" max="100" step="0.0001" disabled={disabled || !hasTable} value={draftY} onChange={event => setDraftY(event.target.value)} />
      </label>
    </div>
    <FloorPlanImage load={load} place={!disabled && hasTable ? (nextX, nextY) => {
      setDraftX(percent(nextX))
      setDraftY(percent(nextY))
    } : undefined}>
      {tables.map(table => {
        const saved = points.find(point => point.tableId === table.id)
        const draft = table.id === tableId && canApply
        if (!draft && !saved) return null
        return <button type="button" className="floor-plan-marker" key={table.id} disabled={disabled}
          aria-label={table.label} aria-pressed={table.id === tableId}
          style={{ left: `${(draft ? x : saved!.x) * 100}%`, top: `${(draft ? y : saved!.y) * 100}%` }}
          onClick={() => select(table.id)}>
          {table.number}
        </button>
      })}
    </FloorPlanImage>
    <div className="floor-plan-editor-actions">
      <button className="ui-button ui-button-secondary" type="button" disabled={!canApply} onClick={() => onChange([...points.filter(point => point.tableId !== tableId), { tableId, x, y }])}><MapPin size={17} aria-hidden="true" />{t('ui.floorPlan.markerApply')}</button>
      {existing ? <button className="ui-button ui-button-secondary" type="button" disabled={disabled} onClick={() => onChange(points.filter(point => point.tableId !== tableId))}><Trash2 size={17} aria-hidden="true" />{t('ui.floorPlan.markerRemove')}</button> : null}
    </div>
  </div>
}
