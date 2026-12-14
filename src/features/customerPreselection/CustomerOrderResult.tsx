import { CheckCircle2, RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '../../shared/ui/Badge'
import { Button, ButtonLink } from '../../shared/ui/Button'
import { StatusMessage } from '../../shared/ui/StatusMessage'
import { orderKitchenLabel } from '../../shared/lib/orderStatus'
import { ConversionTerms } from '../orderConversion/ConversionTerms'
import type { CustomerOrderResultProps } from './types/CustomerOrderResultProps'

export function CustomerOrderResult({ state, blockedByUnknown }: CustomerOrderResultProps) {
  const { t } = useTranslation(), tr = (key: string) => t('ui.customerPreselection.' + key)
  if (blockedByUnknown || ['loading', 'missing', 'denied', 'unknown'].includes(state.phase)) return null
  if (state.errorKey) return <StatusMessage tone="warning" autoHideMs={false}><p>{t('ui.orderConversion.loadFailed')}</p><Button type="button" variant="secondary" disabled={state.busy} onClick={state.refresh}>{t('ui.orderConversion.refresh')}</Button></StatusMessage>
  const saved = state.context?.conversion
  if (!saved) return null
  const order = saved.order
  return <section className="order-conversion customer-order-result" aria-busy={state.busy}>
    <header className="arrival-heading"><h2>{tr('orderTitle')}</h2><Badge>{orderKitchenLabel(order.statusId, order.sentToKitchenAt)}</Badge></header>
    <h3 data-result-heading><CheckCircle2 size={18} />{t('ui.orderConversion.order', { id: order.id })}</h3>
    <p>{tr('orderCreated')}</p>
    <div className="customer-accepted-line"><span>{tr('orderCurrentAmount')}</span><strong>{order.subtotal.toFixed(2)} AZN</strong></div><p className="customer-flow-hint">{tr('orderAmountHint')}</p>
    <div className="arrival-actions"><ButtonLink to={`/orders?sessionId=${saved.tableSessionId}&orderId=${order.id}`}>{tr('orderDetails')}</ButtonLink><Button type="button" variant="secondary" disabled={state.busy} onClick={state.refresh}><RefreshCw size={16} />{t('ui.orderConversion.refresh')}</Button></div>
    <details className="customer-product-history"><summary>{tr('orderHistory')}</summary><ConversionTerms items={saved.accepted.items} total={saved.accepted.total} historical /></details>
  </section>
}
