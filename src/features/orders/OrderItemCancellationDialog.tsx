import { Ban, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CancelOrderItemsRequest } from '../../shared/api/ecafeApi'
import { i18n } from '../../shared/i18n/i18n'
import { Button } from '../../shared/ui/Button'
import { remainingOrderQuantity, type ItemCancellationIntent, type ItemCancellationOrder } from './orderItemCancellation'
import './order-cancellation.css'
import './order-item-cancellation.css'

type Props = {
  order: ItemCancellationOrder; pending: ItemCancellationIntent | null; busy: boolean; error: string
  onClose: () => void; onConfirm: (reason: string, items: CancelOrderItemsRequest['items']) => void
}
export function OrderItemCancellationDialog({ order, pending, busy, error, onClose, onConfirm }: Props) {
  const [selected, setSelected] = useState<Record<number, string>>(() => Object.fromEntries(pending?.body.items.map(item => [item.orderItemId, String(item.quantity)]) ?? []))
  const [reason, setReason] = useState(pending?.body.reason ?? '')
  const dialog = useRef<HTMLElement>(null)
  const controlsRef = useRef({ busy, onClose })
  controlsRef.current = { busy, onClose }
  const items = pending?.body.items ?? Object.entries(selected).map(([id, quantity]) => ({ orderItemId: Number(id), quantity: Number(quantity) }))
  const valid = Boolean(pending) || (reason.trim().length === 0 || reason.trim().length >= 3 && reason.trim().length <= 500) && items.length >= 1 && items.length <= 100 &&
    items.every(item => Number.isSafeInteger(item.quantity) && item.quantity > 0 && item.quantity <= remainingOrderQuantity(order.items.find(line => line.id === item.orderItemId)!))
  const preparing = order.statusId === 2003
  useEffect(() => {
    const focus = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const controls = () => Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled)') ?? []).filter(element => element.getClientRects().length)
    controls()[0]?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); if (!controlsRef.current.busy) controlsRef.current.onClose() }
      if (event.key !== 'Tab') return
      const elements = controls(), first = elements[0], last = elements.at(-1)
      if (!elements.length) { event.preventDefault(); return }
      if (!elements.includes(document.activeElement as HTMLElement) || event.shiftKey && document.activeElement === first || !event.shiftKey && document.activeElement === last) {
        event.preventDefault(); (event.shiftKey ? last : first)?.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; if (focus?.isConnected) focus.focus() }
  }, [])
  return createPortal(<div className="modal-backdrop reservation-action-backdrop">
    <section ref={dialog} role="dialog" aria-modal="true" aria-labelledby="item-cancel-title" aria-describedby="item-cancel-hint" className="reservation-action-dialog item-cancel-dialog">
      <header className="reservation-action-dialog-header"><div className="reservation-action-dialog-icon"><Ban size={20} /></div><h2 id="item-cancel-title">{i18n.t('ui.itemCancel.title', { id: order.id })}</h2><button type="button" className="reservation-action-dialog-close" disabled={busy} aria-label={i18n.t('ui.common.close')} onClick={onClose}><X size={18} /></button></header>
      <div className="reservation-action-dialog-body">
        <p id="item-cancel-hint" className="item-cancel-hint">{i18n.t(preparing ? 'ui.itemCancel.preparing' : 'ui.itemCancel.direct')}</p>
        <div className="item-cancel-layout"><fieldset className="item-cancel-products" disabled={busy || Boolean(pending)}><legend>{i18n.t('ui.itemCancel.products')}</legend>
          {order.items.map(line => {
            const remaining = remainingOrderQuantity(line)
            const checked = selected[line.id] !== undefined
            return <div className={`item-cancel-line${checked ? ' is-selected' : ''}`} key={line.id}>
              <label><input type="checkbox" checked={checked} disabled={remaining === 0 || busy || Boolean(pending) || !checked && items.length >= 100} onChange={event => setSelected(current => { const next = { ...current }; if (event.target.checked) next[line.id] = '1'; else delete next[line.id]; return next })} /><span><strong>{line.name}</strong><small>{i18n.t('ui.itemCancel.remaining', { count: remaining })}{line.cancelledQuantity ? ` · ${i18n.t('ui.itemCancel.cancelledCount', { count: line.cancelledQuantity })}` : ''}</small></span></label>
              <label className="item-cancel-quantity"><span>{i18n.t('ui.itemCancel.quantity')}</span><input type="number" inputMode="numeric" min={1} max={remaining} step={1} value={checked ? selected[line.id] : ''} disabled={!checked || busy || Boolean(pending)} aria-label={i18n.t('ui.itemCancel.quantityFor', { name: line.name })} onChange={event => setSelected(current => ({ ...current, [line.id]: event.target.value }))} /></label>
            </div>
          })}
        </fieldset><aside className="item-cancel-summary"><h3>{i18n.t('ui.itemCancel.summary')}</h3><strong>{i18n.t('ui.itemCancel.selectedCount', { count: items.reduce((sum, item) => sum + (Number.isSafeInteger(item.quantity) ? item.quantity : 0), 0) })}</strong><ul>{items.map(item => <li key={item.orderItemId}><span>{order.items.find(line => line.id === item.orderItemId)?.name}</span><b>× {item.quantity || '–'}</b></li>)}</ul><p>{i18n.t('ui.itemCancel.billing')}</p></aside></div>
        <label className="order-cancel-field" htmlFor="item-cancel-reason">{i18n.t('ui.itemCancel.reasonOptional')}<textarea id="item-cancel-reason" rows={3} minLength={3} maxLength={500} value={reason} disabled={busy || Boolean(pending)} onChange={event => setReason(event.target.value)} /></label>
        {pending ? <p className="item-cancel-uncertain" role="status">{i18n.t('ui.itemCancel.uncertain')}</p> : null}
        {error ? <p className="order-cancel-error" role="alert">{error}</p> : null}
      </div>
      <footer className="reservation-action-dialog-actions"><Button type="button" variant="secondary" disabled={busy} onClick={onClose}>{i18n.t('ui.common.close')}</Button><Button type="button" variant="danger" disabled={busy || !valid} onClick={() => onConfirm(reason, items)}>{busy ? i18n.t('ui.orderCancel.wait') : pending ? i18n.t('ui.orderCancel.retry') : i18n.t(preparing ? 'ui.itemCancel.request' : 'ui.itemCancel.confirm')}</Button></footer>
    </section>
  </div>, document.body)
}
