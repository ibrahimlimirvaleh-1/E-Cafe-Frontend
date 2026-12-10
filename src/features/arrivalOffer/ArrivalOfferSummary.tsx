import { Info, Package } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '../../shared/ui/Badge'
import type { ArrivalOfferSummaryProps } from './types/ArrivalOfferSummaryProps'

export function ArrivalOfferSummary({ offer, depositAmount }: ArrivalOfferSummaryProps) {
  const { t } = useTranslation(), tr = (k: string) => t('ui.arrivalOffer.' + k)
  const original = offer.items.reduce((n, l) => n + l.quantity * l.initialUnitPrice, 0)
  return <aside className="arrival-summary"><div className="arrival-heading"><h3>{tr('total')}</h3><Badge>{tr('notPayment')}</Badge></div>
    <dl className="arrival-ledger"><div><dt>{tr('initialTotal')}</dt><dd>{original.toFixed(2)} AZN</dd></div><div><dt>{tr('selectedInitial')}</dt><dd>{offer.initialIncludedTotal.toFixed(2)} AZN</dd></div><div><dt>{tr('priceChange')}</dt><dd>{offer.priceDifference > 0 ? '+' : ''}{offer.priceDifference.toFixed(2)} AZN</dd></div></dl>
    <div className="arrival-total"><span>{tr('total')}</span><strong>{offer.total.toFixed(2)} AZN</strong></div><p className="arrival-hint"><Info size={16} />{tr('excludedHint')}</p>
    {depositAmount !== undefined ? <div className="arrival-deposit"><span>{tr('deposit')}</span><strong>{depositAmount.toFixed(2)} AZN</strong></div> : null}<p className="arrival-hint">{tr('depositHint')}</p>
    <p className="arrival-hint"><Package size={16} />{tr('noStock')}</p><p className="arrival-hint">{tr('future')}</p>
  </aside>
}
