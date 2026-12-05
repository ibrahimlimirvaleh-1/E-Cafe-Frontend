import { i18n } from '../../shared/i18n/i18n'
import { remainingOrderQuantity } from './orderItemCancellation'
import './order-item-cancellation.css'

export function OrderLineQuantity({ line, name }: { line: { quantity: number; cancelledQuantity?: number }; name?: string }) {
  return <>{remainingOrderQuantity(line)}{name ? ` × ${name}` : ''}{line.cancelledQuantity ? <small className="order-line-cancelled">{i18n.t('ui.itemCancel.cancelledCount', { count: line.cancelledQuantity })}</small> : null}</>
}
