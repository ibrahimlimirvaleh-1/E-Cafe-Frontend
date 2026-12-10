import { Utensils } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '../../shared/ui/Badge'
import type { ArrivalOfferRowsProps } from './types/ArrivalOfferRowsProps'

export function ArrivalOfferRows({ rows, busy = false, onRemove }: ArrivalOfferRowsProps) {
  const { t } = useTranslation(), tr = (key: string) => t('ui.arrivalOffer.' + key)
  return <div className="arrival-lines"><div className="arrival-table-head" aria-hidden="true"><span>{tr('product')}</span><span>{tr('quantity')}</span><span>{tr('initialPrice')}</span><span>{tr('currentPrice')}</span><span>{tr('lineTotal')}</span></div>
    {rows.map(row => <article className="arrival-line" key={row.itemId} data-item-id={row.itemId}>
      <div className="arrival-line-grid"><div className="arrival-product"><span className="arrival-product-icon"><Utensils size={18} /></span><div><h4>{row.currentName || row.name}</h4>{row.currentName && row.currentName !== row.name ? <p className="arrival-hint">{tr('original')}: {row.name}</p> : null}{row.status !== 'available' ? <Badge tone="warning">{tr(row.status)}</Badge> : null}{row.excluded ? <Badge>{tr('excluded')}</Badge> : null}</div></div>
        <div className="arrival-number arrival-quantity"><span className="arrival-mobile-label">{tr('quantity')}</span><strong>{row.quantity}</strong></div>
        <div className="arrival-number"><span className="arrival-mobile-label">{tr('initialPrice')}</span>{row.initialUnitPrice.toFixed(2)} AZN</div>
        <div className="arrival-number"><span className="arrival-mobile-label">{tr('currentPrice')}</span><strong>{row.currentUnitPrice === null ? '—' : row.currentUnitPrice.toFixed(2) + ' AZN'}</strong>{row.status === 'available' && row.currentUnitPrice !== null && row.currentUnitPrice !== row.initialUnitPrice ? <small>{tr(row.currentUnitPrice > row.initialUnitPrice ? 'priceUp' : 'priceDown')}</small> : null}</div>
        <div className="arrival-number arrival-line-total"><span className="arrival-mobile-label">{tr('lineTotal')}</span><strong>{row.lineTotal === null ? '—' : row.lineTotal.toFixed(2) + ' AZN'}</strong></div>
      </div>
      <div className="arrival-row-bottom"><div className="arrival-note"><span>{tr('note')}</span>{row.note || tr('noNote')}</div>{onRemove && !row.excluded ? <button type="button" className="arrival-remove" disabled={busy} onClick={() => onRemove(row.itemId)}>{tr('remove')}</button> : null}</div>
    </article>)}
  </div>
}
