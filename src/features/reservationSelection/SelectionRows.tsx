import { Minus, Plus } from 'lucide-react'
import { ProductPhoto } from '../productPhotos/ProductPhoto'
import { useTranslation } from 'react-i18next'
import { Badge } from '../../shared/ui/Badge'
import type { SelectionRowsProps } from './types/SelectionRowsProps'

export function SelectionRows({ lines, draft, editing = false, reduceOnly = false, busy = false, maxNoteLength, onChange }: SelectionRowsProps) {
  const { t } = useTranslation(), tr = (key: string) => t('ui.reservationSelection.' + key)
  const shown = draft ? draft.flatMap(d => { const line = lines.find(l => l.itemId === d.itemId); return line ? [{ ...line, ...d }] : [] }) : lines
  const change = (id: number, update: { quantity?: number; note?: string | null }) => onChange?.((draft || []).map(d => d.itemId === id ? { ...d, ...update } : d))
  return <div className="selection-lines">{shown.length ? shown.map(line => <article className="selection-line" key={line.itemId} data-item-id={line.itemId}>
    <div className={`selection-line-top${editing ? ' is-editing' : ''}`}><div className="selection-line-name"><ProductPhoto itemId={line.itemId} /><div><h4>{line.name}{!editing ? ` × ${line.quantity}` : ''}</h4><p>{line.initialUnitPrice.toFixed(2)} AZN · {tr('initialPrice')}</p>{line.excluded ? <Badge tone="danger">{tr('removed')}</Badge> : null}</div></div>
      {editing && !line.excluded ? <div className="selection-quantity">
        <button type="button" disabled={busy || line.quantity <= 1} aria-label={t('ui.reservationSelection.quantityDecrease', { name: line.name })} title={t('ui.reservationSelection.quantityDecrease', { name: line.name })} onClick={() => change(line.itemId, { quantity: line.quantity - 1 })}><Minus size={16} /></button>
        <output aria-live="polite" aria-label={line.name}>{line.quantity}</output>
        <button type="button" disabled={busy || reduceOnly || line.quantity >= 2147483647} aria-label={t('ui.reservationSelection.quantityIncrease', { name: line.name })} title={t('ui.reservationSelection.quantityIncrease', { name: line.name })} onClick={() => change(line.itemId, { quantity: line.quantity + 1 })}><Plus size={16} /></button>
      </div> : <div className="selection-line-value">{(line.initialUnitPrice * line.quantity).toFixed(2)} AZN{line.excluded ? <small>{tr('excluded')}</small> : null}</div>}
    </div>
    {editing ? <><label className="selection-note-editor"><span>{tr('note')} · {tr('optional')}</span><textarea rows={2} aria-label={`${line.name} · ${tr('note')}`} value={line.note ?? ''} maxLength={maxNoteLength} disabled={busy || reduceOnly || line.excluded} onChange={e => change(line.itemId, { note: e.target.value || null })} /></label><div className="selection-line-actions"><button type="button" disabled={busy} onClick={() => onChange?.((draft || []).filter(d => d.itemId !== line.itemId))}>{tr('remove')}</button>{reduceOnly ? <span className="selection-hint">{tr('noteLocked')}</span> : null}</div></> : <p className="selection-note"><span>{tr('note')}</span>{line.note || tr('noNote')}</p>}
  </article>) : <div className="selection-empty"><strong>{tr('empty')}</strong><p>{tr('emptyHint')}</p></div>}</div>
}
