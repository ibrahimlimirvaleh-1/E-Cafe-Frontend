import { Info, LockKeyhole, Package } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '../../shared/ui/Badge'
import type { SelectionSummaryProps } from './types/SelectionSummaryProps'

export function SelectionSummary({ selection, draft, depositAmount, customerView = false }: SelectionSummaryProps) {
  const { t } = useTranslation(), tr = (key: string) => t('ui.reservationSelection.' + key)
  const lines = draft ? draft.flatMap(d => { const l = selection.items.find(l => l.itemId === d.itemId); return l ? [{ ...l, ...d }] : [] }) : selection.items
  const total = draft ? lines.reduce((sum, l) => sum + (l.excluded ? 0 : l.initialUnitPrice * l.quantity), 0) : selection.calculableTotal
  if (customerView) return <aside className="selection-financial customer-selection-summary"><div className="selection-total"><span>{t('ui.customerPreselection.initialTotal')}</span><strong>{total.toFixed(2)} AZN</strong></div><p className="selection-hint">{t('ui.customerPreselection.initialPriceHint')}</p><p className="selection-hint">{t('ui.customerPreselection.notOrder')}</p><p className="selection-hint">{t('ui.customerPreselection.depositHint', { amount: depositAmount.toFixed(2) + ' AZN' })}</p></aside>
  return <aside className="selection-financial"><div className="selection-section-heading"><h3>{tr('initialPrice')}</h3><Badge>{tr('notPayment')}</Badge></div>
    <dl className="selection-ledger">{lines.map(l => <div key={l.itemId}><dt>{l.name} × {l.quantity}{l.excluded ? ` · ${tr('excluded')}` : ''}</dt><dd>{l.excluded ? '—' : (l.initialUnitPrice * l.quantity).toFixed(2) + ' AZN'}</dd></div>)}</dl>
    <div className="selection-total"><span>{tr('total')}</span><strong>{total.toFixed(2)} AZN</strong></div>
    <p className="selection-hint"><Info size={16} />{tr('priceHint')}</p>
    <div className="selection-deposit"><span>{tr('deposit')}</span><strong>{depositAmount.toFixed(2)} AZN</strong></div><p className="selection-hint">{tr('depositHint')}</p>
    <p className="selection-hint"><Package size={16} />{tr('noStock')}</p><p className="selection-hint"><LockKeyhole size={16} />{tr('future')}</p>
  </aside>
}
