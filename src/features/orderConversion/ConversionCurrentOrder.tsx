import { useTranslation } from 'react-i18next'
import { OrderLineQuantity } from '../orders/OrderLineQuantity'
import type { ConversionOrder } from './types/ConversionOrder'
export function ConversionCurrentOrder({ order }: { order: ConversionOrder }) {
  const { t } = useTranslation()
  return <div className="conversion-current-order"><h3>{t('ui.orderConversion.currentProducts')}</h3>{order.items.map(line => <div key={line.id} className="conversion-current-line"><div><strong><OrderLineQuantity line={line} name={line.name} /></strong><small>{line.unitPrice.toFixed(2)} AZN · {t('ui.orderConversion.acceptedPrice')}</small>{line.note ? <p className="conversion-note">{line.note}</p> : null}</div><strong>{line.lineTotal.toFixed(2)} AZN</strong></div>)}<div className="conversion-total"><span>{t('ui.orderConversion.currentSubtotal')}</span><strong>{order.subtotal.toFixed(2)} AZN</strong></div><p className="conversion-hint">{t('ui.orderConversion.subtotalHint')}</p></div>
}
