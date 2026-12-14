import { Minus, Plus, Trash2, Utensils } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from '../../shared/ui/Button'
import { SafeImage } from '../../shared/ui/SafeImage'
import type { SelectionProductPickerProps } from './types/SelectionProductPickerProps'
import './reservation-creation.css'
export function SelectionProductPicker({ items, draft, disabled, readOnly = false, maxNoteLength, onChange }: SelectionProductPickerProps) {
  const { t } = useTranslation(), tr = (key: string) => t('ui.reservationCreate.' + key)
  return <div className="selection-product-picker">{items.map(item => {
    const selected = draft.find(l => l.itemId === item.itemId)
    const update = (value: { quantity?: number; note?: string | null }) => onChange(draft.map(l => l.itemId === item.itemId ? { ...l, ...value } : l))
    return <article className="selection-product-choice" key={item.itemId} data-product-id={item.itemId}>
      {item.image ? <SafeImage className="selection-product-photo" src={item.image} alt={item.name} /> : <div className="selection-product-photo selection-product-placeholder"><Utensils size={28} aria-hidden="true" /></div>}
      <div className="selection-product-choice-body"><h3>{item.name}</h3><p className="selection-hint">{item.description}</p><strong>{item.price.toFixed(2)} AZN <small>{tr('initialPrice')}</small></strong>
        {readOnly ? selected ? <p className="selection-note">× {selected.quantity} · {selected.note || tr('noNote')}</p> : null : selected ? <><div className="selection-product-controls"><button type="button" title={t('ui.reservationSelection.quantityDecrease', { name: item.name })} aria-label={t('ui.reservationSelection.quantityDecrease', { name: item.name })} disabled={disabled || selected.quantity <= 1} onClick={() => update({ quantity: selected.quantity - 1 })}><Minus size={16} /></button><output aria-live="polite" aria-label={item.name}>{selected.quantity}</output><button type="button" title={t('ui.reservationSelection.quantityIncrease', { name: item.name })} aria-label={t('ui.reservationSelection.quantityIncrease', { name: item.name })} disabled={disabled || selected.quantity >= 2147483647} onClick={() => update({ quantity: selected.quantity + 1 })}><Plus size={16} /></button><button type="button" title={`${tr('remove')} · ${item.name}`} aria-label={`${tr('remove')} · ${item.name}`} disabled={disabled} onClick={() => onChange(draft.filter(l => l.itemId !== item.itemId))}><Trash2 size={16} /></button></div>
          <label className="selection-note-editor"><span>{tr('note')} · {tr('optional')}</span><textarea rows={2} maxLength={maxNoteLength} disabled={disabled} value={selected.note || ''} aria-label={`${item.name} · ${tr('note')}`} onChange={event => update({ note: event.target.value || null })} /></label></> : <Button type="button" variant="secondary" disabled={disabled} onClick={() => onChange([...draft, { itemId: item.itemId, quantity: 1, note: null }])}><Plus size={16} />{tr('add')}</Button>}
      </div>
    </article>
  })}</div>
}
