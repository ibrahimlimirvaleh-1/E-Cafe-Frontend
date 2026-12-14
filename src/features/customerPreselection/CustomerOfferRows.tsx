import { Check, Trash2, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '../../shared/ui/Badge'
import { Button } from '../../shared/ui/Button'
import { ProductPhoto } from '../productPhotos/ProductPhoto'
import type { CustomerOfferRowsProps } from './types/CustomerOfferRowsProps'

export function CustomerOfferRows({ items, busy = false, removalId, onRemove, onConfirmRemove, onCancelRemove }: CustomerOfferRowsProps) {
  const { t } = useTranslation(), tr = (key: string) => t('ui.customerPreselection.' + key)
  return <div className="arrival-lines customer-offer-lines">{items.map(line => {
    const changed = line.included && line.currentUnitPrice !== null && line.currentUnitPrice !== line.initialUnitPrice
    const delta = (line.currentUnitPrice! - line.initialUnitPrice) * line.quantity
    return <article className="arrival-line customer-offer-line" data-item-id={line.itemId} key={line.itemId}>
      <div className="customer-offer-line-main"><div className="customer-product-name"><ProductPhoto itemId={line.itemId} /><div><h3>{line.currentName || line.name} <span>× {line.quantity}</span></h3>
        {line.availability !== 'available' ? <Badge tone="warning">{t('ui.arrivalOffer.' + (line.availability === 'notOnSale' ? 'removed' : 'unavailable'))}</Badge> : null}
        {line.excludedByCustomer ? <Badge>{t('ui.arrivalOffer.excluded')}</Badge> : null}
        {line.note ? <p className="customer-product-note"><span>{t('ui.arrivalOffer.note')}: </span>{line.note}</p> : null}
      </div></div>{line.included ? <div className="customer-offer-line-price">{changed ? <del>{(line.initialUnitPrice * line.quantity).toFixed(2)} AZN</del> : null}<strong>{line.lineAmount!.toFixed(2)} AZN</strong>{line.quantity > 1 ? <small>{line.currentUnitPrice!.toFixed(2)} AZN · {tr('perItem')}</small> : null}{changed ? <small>{t('ui.customerPreselection.priceDelta', { amount: `${delta > 0 ? '+' : ''}${delta.toFixed(2)} AZN` })}</small> : null}</div> : null}</div>
      {onRemove && line.included && !line.excludedByCustomer ? removalId === line.itemId ? <div className="customer-remove-confirm" role="group" aria-label={tr('removeConfirm')}><p>{t('ui.customerPreselection.removeTitle', { name: line.currentName || line.name })}</p><p>{tr('removeHint')}</p><div className="arrival-actions"><Button data-confirm-remove type="button" variant="secondary" disabled={busy} onClick={onCancelRemove}><X size={16} />{tr('keepProduct')}</Button><Button type="button" disabled={busy} onClick={onConfirmRemove}><Check size={16} />{tr('removeConfirm')}</Button></div></div> : <button className="arrival-remove" data-remove-product={line.itemId} type="button" disabled={busy} onClick={() => onRemove(line.itemId)}><Trash2 size={14} />{t('ui.arrivalOffer.remove')}</button> : null}
    </article>
  })}</div>
}
