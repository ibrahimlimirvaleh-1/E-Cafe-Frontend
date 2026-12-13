import { UtensilsCrossed } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { ConversionTermsProps } from './types/ConversionTermsProps'
import './order-conversion.css'

export function ConversionTerms({ items, total, historical = false }: ConversionTermsProps) {
  const { t } = useTranslation()
  return <div className="conversion-terms">
    <div className="conversion-section-heading"><h3>{t('ui.orderConversion.products')}</h3><span>{t('ui.orderConversion.readOnly')}</span></div>
    <p className="conversion-hint">{t('ui.orderConversion.immutable')}</p>
    {items.map(line => <div className="conversion-line" key={line.itemId}><div className="conversion-product-icon"><UtensilsCrossed size={18} aria-hidden="true" /></div><div className="conversion-product"><strong>{line.name} <span>× {line.quantity}</span></strong><small>{line.unitPrice.toFixed(2)} AZN · {t('ui.orderConversion.acceptedPrice')}</small>{line.note ? <p className="conversion-note"><span>{t('ui.orderConversion.customerNote')}</span> {line.note}</p> : null}</div><strong className="conversion-line-amount">{line.lineAmount.toFixed(2)} AZN</strong></div>)}
    <div className="conversion-total"><span>{t(historical ? 'ui.orderConversion.historicalTotal' : 'ui.orderConversion.acceptedTotal')}</span><strong>{total.toFixed(2)} AZN</strong></div>
    <p className="conversion-hint">{t(historical ? 'ui.orderConversion.historicalHint' : 'ui.orderConversion.noteHint')}</p>
  </div>
}
